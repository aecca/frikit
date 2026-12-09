import { cn } from "cn";
import { type CSSProperties, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, ImageOffIcon, RotateCwIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { ModelStatus } from "~/components/model-status";
import { ModelWorking, modelProgress } from "~/components/model-working";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { previewOf, usePreviews } from "~/lib/codecs/thumbnail";
import { isHeif } from "~/lib/codecs/types";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { decodeImage } from "~/lib/image";
import { estimateModelRamMb } from "~/lib/memory";
import { useModel } from "~/lib/model";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { fitStage, stage } from "~/lib/stage";
import { nextTurn, textName } from "./logic";
import { downloadSize, openReader } from "./reader";

type Picture = { file: File; url?: string; turns: number };
type Size = { width: number; height: number };
type Reading =
  | { state: "waiting" }
  | { state: "reading"; done: number; total: number }
  | { state: "done"; found: boolean }
  | { state: "unreadable" }
  | { state: "failed" };

function turnedRatio(natural: Size | undefined, turns: number) {
  if (!natural) return 4 / 3;
  return turns % 2 === 1 ? natural.height / natural.width : natural.width / natural.height;
}

function TurnedPicture({
  url,
  turns,
  alt,
  natural,
  onNatural,
}: {
  url: string;
  turns: number;
  alt: string;
  natural?: Size;
  onNatural: (size: Size) => void;
}) {
  const sideways = turns % 2 === 1;
  const ratio = turnedRatio(natural, turns);
  return (
    <div className={stage}>
      <div className={cn("relative overflow-hidden rounded-md shadow-[0_1px_3px_oklch(0_0_0/12%)]", !natural && "invisible")} style={fitStage(ratio)}>
        <img
          src={url}
          alt={alt}
          draggable={false}
          onLoad={(event) => {
            const { naturalWidth, naturalHeight } = event.currentTarget;
            if (naturalWidth && naturalHeight) onNatural({ width: naturalWidth, height: naturalHeight });
          }}
          className="absolute top-1/2 left-1/2 max-w-none"
          style={{
            width: sideways ? `${100 / ratio}%` : "100%",
            height: sideways ? `${100 * ratio}%` : "100%",
            transform: `translate(-50%, -50%) rotate(${turns * 90}deg)`,
          }}
        />
      </div>
    </div>
  );
}

export default function ImageToText({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const t = messages.tools["image-to-text"].ui;
  const modelText = messages.components.modelStatus;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [picture, setPicture] = useState<Picture>();
  const [natural, setNatural] = useState<{ url: string; size: Size }>();
  const [reading, setReading] = useState<Reading>({ state: "waiting" });
  const [text, setText] = useState("");
  const reader = useModel({ open: openReader, size: downloadSize, needed: picture?.url !== undefined });
  const { model } = reader;
  const job = useRef(0);
  const previews = usePreviews();

  const read = useEffectEvent(async (target: Picture) => {
    const engine = reader.engine.current;
    if (!engine) return;
    const ticket = ++job.current;
    setReading({ state: "reading", done: 0, total: 0 });
    const result = await engine.read(target.file, target.turns, (done, total) => {
      if (job.current === ticket) setReading({ state: "reading", done, total });
    });
    if (job.current !== ticket) return;
    if ("text" in result) {
      setText(result.text);
      setReading({ state: "done", found: result.text.length > 0 });
    } else setReading({ state: result.problem });
  });

  useEffect(() => {
    if (model.state === "ready" && picture && reading.state === "waiting") void read(picture);
  }, [model.state, picture, reading.state]);

  async function choose(files: File[]) {
    const file = files[0];
    if (!file) return;
    const ticket = ++job.current;
    const url = await previewUrl(file);
    if (job.current !== ticket) {
      previews.release(url);
      return;
    }
    previews.release(picture?.url);
    setPicture({ file, url, turns: 0 });
    setText("");
    setReading(url ? { state: "waiting" } : { state: "unreadable" });
  }

  async function previewUrl(file: File) {
    const image = await decodeImage(file).catch(() => undefined);
    if (!image) return undefined;
    try {
      return isHeif(file) ? previews.track(await previewOf(image)) : previews.track(file);
    } catch {
      return undefined;
    } finally {
      image.close();
    }
  }

  function rotate() {
    if (!picture) return;
    job.current += 1;
    setPicture({ ...picture, turns: nextTurn(picture.turns) });
    setText("");
    setReading({ state: "waiting" });
  }

  function cancel() {
    job.current += 1;
    reader.stop();
    previews.release(picture?.url);
    setPicture(undefined);
    setText("");
    setReading({ state: "waiting" });
  }

  if (!picture) {
    return (
      <WorkspaceEmpty className="gap-3">
        <FileDrop lang={lang} kind="image" onFiles={choose} />
        <ModelStatus lang={lang} model={model} size={reader.size} onRetry={reader.retry} />
      </WorkspaceEmpty>
    );
  }

  const name = textName(picture.file.name);
  const size = natural && natural.url === picture.url ? natural.size : undefined;
  const loading = model.state !== "ready" && model.state !== "failed" && reading.state !== "unreadable";
  const progress = reading.state === "reading" && reading.total > 0 ? reading.done / reading.total : null;

  function busy() {
    if (model.state === "failed") return null;
    if (loading) return { label: model.state === "downloading" ? modelText.downloading : modelText.preparing, value: modelProgress(model) };
    if (reading.state === "waiting" || reading.state === "reading") return { label: t.reading, value: progress };
    return null;
  }

  function downloadText() {
    saveBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), name);
  }

  function actions(wide: boolean) {
    const working = busy();
    if (working) {
      return <WorkingButton className={wide ? "h-9 w-64" : "h-10 min-w-0 flex-1"} label={working.label} value={working.value} />;
    }
    return (
      <>
        <CopyButton value={text} size={wide ? "default" : "sm"} compact={!wide} />
        <MainButton size={wide ? "default" : "lg"} className={wide ? undefined : "min-w-0 flex-1"} disabled={!text} onClick={downloadText}>
          <DownloadIcon />
          {t.download}
        </MainButton>
      </>
    );
  }

  function body() {
    if (model.state === "failed") {
      return (
        <div className="m-auto p-6">
          <ModelStatus lang={lang} model={model} size={reader.size} onRetry={reader.retry} />
        </div>
      );
    }
    if (loading) return <ModelWorking lang={lang} model={model} className="flex-1" onCancel={cancel} />;
    if (reading.state === "failed") {
      return (
        <p role="alert" className="m-auto p-6 text-center text-sm text-pretty text-destructive">
          {t.failed}
        </p>
      );
    }
    if (reading.state === "done") {
      if (!reading.found) return <p className="m-auto max-w-xs p-6 text-center text-sm text-pretty text-muted-foreground">{t.empty}</p>;
      return (
        <Textarea
          aria-labelledby={`${id}-title`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="min-h-56 flex-1 resize-none rounded-none border-0 bg-transparent px-4 py-3.5 text-sm leading-relaxed focus-visible:ring-0 lg:min-h-0 lg:field-sizing-fixed md:text-[15px]"
        />
      );
    }
    return (
      <Working
        className="flex-1"
        title={t.reading}
        detail={reading.state === "reading" && reading.total > 0 ? t.lines(reading.done, reading.total) : undefined}
        value={progress}
        onCancel={cancel}
      />
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={picture.file.name} className="@2xl/main:col-span-2">
        <CanvasBar title={picture.file.name} meta={formatBytes(picture.file.size, locale)}>
          <Button variant="outline" onClick={rotate} disabled={reading.state === "unreadable"}>
            <RotateCwIcon />
            {t.rotate}
          </Button>
          <FileDrop lang={lang} kind="image" compact onFiles={choose} />
          <span aria-hidden className="mx-1.5 hidden h-5 w-px bg-border @2xl/main:block" />
          <div className="hidden items-center gap-2 @2xl/main:flex">{actions(true)}</div>
        </CanvasBar>

        {loading && <MemoryWarning neededMb={estimateModelRamMb(reader.size)} />}

        {reading.state === "unreadable" || !picture.url ? (
          <CanvasProblem icon={<ImageOffIcon />}>{t.unreadable}</CanvasProblem>
        ) : (
          <div
            style={{ "--page-ratio": turnedRatio(size, picture.turns) } as CSSProperties}
            className="grid flex-1 gap-4 lg:min-h-(--stage-h) lg:grid-cols-[minmax(0,min(50%,calc(var(--stage-h)*var(--page-ratio))))_minmax(0,1fr)]"
          >
            <TurnedPicture
              key={picture.url}
              url={picture.url}
              turns={picture.turns}
              alt={t.preview}
              natural={size}
              onNatural={(next) => picture.url && setNatural({ url: picture.url, size: next })}
            />
            <section
              aria-labelledby={`${id}-title`}
              className="flex min-h-72 flex-col overflow-hidden rounded-xl bg-card shadow-raise ring-1 ring-border transition-shadow focus-within:ring-ring/60 max-lg:order-first"
            >
              <div className="flex h-11 shrink-0 items-center border-b px-4">
                <h2 id={`${id}-title`} className="min-w-0 flex-1 truncate text-sm font-medium">
                  {t.text}
                </h2>
              </div>
              {body()}
            </section>
          </div>
        )}
        <p aria-live="polite" className="sr-only">
          {reading.state === "done" ? (reading.found ? t.ready : t.empty) : ""}
        </p>

        <div className="sticky bottom-0 z-20 -mx-(--gutter) -mb-4 flex items-center gap-2 border-t bg-background px-(--gutter) py-3 @2xl/main:hidden">
          {actions(false)}
        </div>
      </Canvas>
    </Workspace>
  );
}
