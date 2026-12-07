import { cn } from "cn";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, ImageOffIcon, RotateCwIcon } from "~/components/icons";
import { JobProgress } from "~/components/job-progress";
import { ModelStatus } from "~/components/model-status";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { previewOf, usePreviews } from "~/lib/codecs/thumbnail";
import { isHeif } from "~/lib/codecs/types";
import { saveBlob } from "~/lib/download";
import { decodeImage } from "~/lib/image";
import { useModel } from "~/lib/model";
import type { Lang } from "~/lib/paths";
import { fitStage, stage } from "~/lib/stage";
import { nextTurn, textName } from "./logic";
import { downloadSize, openReader } from "./reader";

type Picture = { file: File; url?: string; turns: number };
type Size = { width: number; height: number };

function TurnedPicture({ url, turns, alt }: { url: string; turns: number; alt: string }) {
  const [natural, setNatural] = useState<Size>();
  const sideways = turns % 2 === 1;
  const ratio = natural ? (sideways ? natural.height / natural.width : natural.width / natural.height) : 4 / 3;
  return (
    <div className={stage}>
      <div className={cn("relative overflow-hidden rounded-md shadow-[0_1px_3px_oklch(0_0_0/12%)]", !natural && "invisible")} style={fitStage(ratio)}>
        <img
          src={url}
          alt={alt}
          draggable={false}
          onLoad={(event) => {
            const { naturalWidth, naturalHeight } = event.currentTarget;
            if (naturalWidth && naturalHeight) setNatural({ width: naturalWidth, height: naturalHeight });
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
type Reading =
  | { state: "waiting" }
  | { state: "reading"; done: number; total: number }
  | { state: "done"; found: boolean }
  | { state: "unreadable" }
  | { state: "failed" };

export default function ImageToText({ lang }: { lang: Lang }) {
  const t = useMessages().tools["image-to-text"].ui;
  const id = useId();
  const [picture, setPicture] = useState<Picture>();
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

  function status() {
    if (reading.state === "unreadable") {
      return (
        <p role="alert" className="text-sm text-destructive">
          {t.unreadable}
        </p>
      );
    }
    if (model.state !== "ready") {
      return <ModelStatus lang={lang} model={model} size={reader.size} onRetry={reader.retry} onCancel={cancel} />;
    }
    if (reading.state === "failed") {
      return (
        <p role="alert" className="text-sm text-destructive">
          {t.failed}
        </p>
      );
    }
    if (reading.state === "done") {
      if (!reading.found) return <p className="text-sm text-muted-foreground">{t.empty}</p>;
      return (
        <>
          <label htmlFor={id} className="sr-only">
            {t.text}
          </label>
          <Textarea
            id={id}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="min-h-72 p-4 sm:min-h-96 md:text-base"
          />
          <div className="flex flex-wrap gap-2">
            <CopyButton value={text} />
            <Button
              variant="outline"
              disabled={!text}
              onClick={() => saveBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), name)}
            >
              <DownloadIcon />
              {t.download}
            </Button>
          </div>
        </>
      );
    }
    return (
      <JobProgress
        label={t.reading}
        value={reading.state === "reading" && reading.total > 0 ? reading.done / reading.total : null}
        onCancel={cancel}
      />
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={picture.file.name}>
        <CanvasBar title={picture.file.name}>
          <Button variant="outline" size="sm" onClick={rotate} disabled={reading.state === "unreadable"}>
            <RotateCwIcon />
            {t.rotate}
          </Button>
          <FileDrop lang={lang} kind="image" compact onFiles={choose} />
        </CanvasBar>
        {reading.state === "unreadable" ? (
          <CanvasProblem icon={<ImageOffIcon />}>{t.unreadable}</CanvasProblem>
        ) : (
          picture.url ? (
            <TurnedPicture key={picture.url} url={picture.url} turns={picture.turns} alt={t.preview} />
          ) : (
            <ImageOffIcon className="mx-auto my-16 size-8 text-muted-foreground" />
          )
        )}
      </Canvas>
      <Panel aria-label={t.text} className="@5xl/main:w-auto">
        <PanelResult className="flex-1 border-t-0 pt-0">
          <div className="grid content-start gap-4">
            {status()}
            <p aria-live="polite" className="sr-only">
              {reading.state === "done" ? (reading.found ? t.ready : t.empty) : ""}
            </p>
          </div>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
