import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { CompareView } from "~/components/compare-view";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, ImageOffIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { ModelStatus } from "~/components/model-status";
import { ModelWorking, modelProgress } from "~/components/model-working";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { isHeif } from "~/lib/codecs/types";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { decodeImage, encodeCanvas, formatOfType, imageFormats, paint } from "~/lib/image";
import { useModel } from "~/lib/model";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { stageCover } from "~/lib/stage";
import { useSteadyProgress } from "~/lib/steady-progress";
import { canUpscale, largestOutput, outputName, outputType, plan, type Scale, scalesFor } from "./logic";
import { downloadSize, openUpscaler } from "./upscaler";

type Picture =
  | { state: "reading" }
  | { state: "ready"; bitmap: ImageBitmap; preview: Blob }
  | { state: "unreadable" };
type Result =
  | { state: "working"; done: number; total: number }
  | { state: "done"; blob: Blob; width: number; height: number; reduced: boolean }
  | { state: "failed" };
type Finished = Extract<Result, { state: "done" }>;
type Upscale = ReturnType<typeof useUpscale>;
type Busy = { label: string; value: number | null } | null;

async function fullPreview(file: File, bitmap: ImageBitmap) {
  if (!isHeif(file)) return file;
  const canvas = paint(bitmap, bitmap.width, bitmap.height);
  try {
    return await encodeCanvas(canvas, "jpeg", 0.92);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

function without(previous: Partial<Record<Scale, Result>>, chosen: Scale) {
  const next = { ...previous };
  delete next[chosen];
  return next;
}

function dimensions(width: number, height: number, locale: string) {
  return `${formatNumber(width, locale)} × ${formatNumber(height, locale)} px`;
}

function useUpscale() {
  const [file, setFile] = useState<File>();
  const [picture, setPicture] = useState<Picture>({ state: "reading" });
  const [scale, setScale] = useState<Scale>(2);
  const [results, setResults] = useState<Partial<Record<Scale, Result>>>({});
  const reading = useRef<AbortController | undefined>(undefined);
  const job = useRef<{ cancel: () => void } | undefined>(undefined);
  const decoded = useRef<ImageBitmap | undefined>(undefined);
  const ready = picture.state === "ready" ? picture : undefined;
  const size = ready ? { width: ready.bitmap.width, height: ready.bitmap.height } : undefined;
  const allowed = size ? canUpscale(size.width, size.height) : false;
  const usable = picture.state !== "unreadable" && (!size || allowed);
  const upscaler = useModel({ open: openUpscaler, size: downloadSize, needed: file !== undefined && usable });
  const { model } = upscaler;
  const current = results[scale];

  useEffect(
    () => () => {
      reading.current?.abort();
      job.current?.cancel();
      decoded.current?.close();
    },
    [],
  );

  function halt() {
    job.current?.cancel();
    job.current = undefined;
  }

  const start = useEffectEvent(async (bitmap: ImageBitmap, chosen: Scale) => {
    const engine = upscaler.engine.current;
    if (!engine || !file) return;
    const steps = plan(bitmap.width, bitmap.height, chosen);
    const entry = { cancel: () => {} };
    const update = (result: Result) => {
      if (job.current === entry) setResults((previous) => ({ ...previous, [chosen]: result }));
    };
    job.current = entry;
    update({ state: "working", done: 0, total: 0 });
    let copy: ImageBitmap;
    try {
      copy = await createImageBitmap(bitmap);
    } catch {
      update({ state: "failed" });
      job.current = undefined;
      return;
    }
    if (job.current !== entry) {
      copy.close();
      return;
    }
    const task = engine.upscale(copy, steps, outputType(file.type), (completed, total) =>
      update({ state: "working", done: completed, total }),
    );
    entry.cancel = task.cancel;
    const outcome = await task.done;
    if (job.current !== entry) return;
    if ("upscaled" in outcome) {
      const { blob, width, height } = outcome.upscaled;
      update({ state: "done", blob, width, height, reduced: steps.reduced });
    } else update({ state: "failed" });
    job.current = undefined;
  });

  useEffect(() => {
    if (model.state === "ready" && ready && allowed && !current) void start(ready.bitmap, scale);
  }, [model.state, ready, allowed, current, scale]);

  async function read(next: File, controller: AbortController) {
    try {
      const bitmap = await decodeImage(next);
      const preview = await fullPreview(next, bitmap);
      if (controller.signal.aborted) {
        bitmap.close();
        return;
      }
      decoded.current = bitmap;
      setPicture({ state: "ready", bitmap, preview });
    } catch {
      if (!controller.signal.aborted) setPicture({ state: "unreadable" });
    }
  }

  function clear() {
    halt();
    reading.current?.abort();
    reading.current = undefined;
    decoded.current?.close();
    decoded.current = undefined;
    setResults({});
    setPicture({ state: "reading" });
  }

  function choose(files: File[]) {
    const next = files[0];
    if (!next) return;
    clear();
    const controller = new AbortController();
    reading.current = controller;
    setFile(next);
    setScale(2);
    void read(next, controller);
  }

  function reset() {
    clear();
    setFile(undefined);
  }

  function cancel() {
    reset();
    upscaler.stop();
  }

  function changeScale(next: Scale) {
    if (next === scale) return;
    if (current?.state === "working") {
      halt();
      setResults((previous) => without(previous, scale));
    }
    setScale(next);
  }

  function stop() {
    const other = scale === 2 ? 4 : 2;
    if (results[other]?.state !== "done") {
      reset();
      return;
    }
    halt();
    setResults((previous) => without(previous, scale));
    setScale(other);
  }

  function retry() {
    setResults((previous) => without(previous, scale));
  }

  return { file, picture, ready, size, allowed, usable, scale, current, upscaler, choose, cancel, changeScale, stop, retry };
}

function useBusy(upscale: Upscale): Busy {
  const messages = useMessages();
  const t = messages.tools["image-upscale"].ui;
  const preparing = messages.components.modelStatus.preparing;
  const { current, scale, file, upscaler, usable, picture } = upscale;
  const { model } = upscaler;
  const working = current?.state === "working" ? current : undefined;
  const progress = useSteadyProgress(working?.done ?? 0, working?.total ?? 0, {
    key: `${file?.name}:${file?.lastModified}:${scale}`,
    guess: scale === 4 ? 1200 : 500,
  });
  if (!file || !usable) return null;
  if (model.state !== "ready" && model.state !== "failed") {
    return { label: model.state === "downloading" ? messages.components.modelStatus.downloading : preparing, value: modelProgress(model) };
  }
  if (working) return working.total > 0 ? { label: t.working, value: progress } : { label: preparing, value: null };
  if (picture.state === "reading") return { label: t.working, value: null };
  return null;
}

export default function ImageUpscale({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["image-upscale"];
  const t = texts.ui;
  const id = useId();
  const upscale = useUpscale();
  const { file, size, scale, current, upscaler } = upscale;
  const { model } = upscaler;
  const done = current?.state === "done" ? current : undefined;
  const busy = useBusy(upscale);

  if (!file) {
    return (
      <WorkspaceEmpty className="gap-3">
        <FileDrop lang={lang} kind="image" onFiles={upscale.choose} />
        <ModelStatus lang={lang} model={model} size={upscaler.size} onRetry={upscaler.retry} />
      </WorkspaceEmpty>
    );
  }

  const offered = size ? scalesFor(size.width, size.height) : [];

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <UpscaleBar lang={lang} file={file} size={size} done={done} onFiles={upscale.choose} />
        <MemoryWarning neededMb={scale === 4 ? 320 : 140} />
        <UpscaleView lang={lang} file={file} upscale={upscale} busy={busy} />
      </Canvas>

      <Panel aria-label={texts.name}>
        {offered.length > 0 && (
          <PanelGroup label={t.scale} labelId={`${id}-scale`}>
            <SegmentedControl
              aria-labelledby={`${id}-scale`}
              value={String(scale) as `${Scale}`}
              onValueChange={(nextScale) => upscale.changeScale(Number(nextScale) as Scale)}
              options={offered.map((value) => ({ value: String(value) as `${Scale}`, label: `×${value}` }))}
            />
          </PanelGroup>
        )}

        <UpscaleResult lang={lang} file={file} upscale={upscale} done={done} busy={busy} />
      </Panel>
      <p aria-live="polite" className="sr-only">
        {done ? t.finished : ""}
      </p>
    </Workspace>
  );
}

function UpscaleBar({
  lang,
  file,
  size,
  done,
  onFiles,
}: {
  lang: Lang;
  file: File;
  size?: Size;
  done?: Finished;
  onFiles: (files: File[]) => void;
}) {
  const locale = useNumberLocale(lang);
  const before = size ? dimensions(size.width, size.height, locale) : formatBytes(file.size, locale);
  const meta = done && size ? `${before} → ${dimensions(done.width, done.height, locale)}` : before;

  return (
    <CanvasBar title={file.name} meta={meta}>
      <FileDrop lang={lang} kind="image" compact onFiles={onFiles} />
    </CanvasBar>
  );
}

function UpscaleView({ lang, file, upscale, busy }: { lang: Lang; file: File; upscale: Upscale; busy: Busy }) {
  const t = useMessages().tools["image-upscale"].ui;
  const locale = useNumberLocale(lang);
  const { picture, size, allowed, scale, current, upscaler } = upscale;
  const { model } = upscaler;
  const before = useObjectUrl(upscale.ready?.preview ?? null);
  const after = useObjectUrl(current?.state === "done" ? current.blob : null);

  if (picture.state === "unreadable") return <CanvasProblem icon={<ImageOffIcon />}>{t.unreadable}</CanvasProblem>;
  if (size && !allowed) {
    return <CanvasProblem icon={<ImageOffIcon />}>{t.tooLarge(formatNumber(largestOutput, locale))}</CanvasProblem>;
  }

  function cover() {
    if (model.state !== "ready") {
      return <ModelWorking lang={lang} model={model} className={stageCover} onCancel={upscale.cancel} onRetry={upscaler.retry} />;
    }
    if (current?.state !== "working" || !busy) return null;
    return <Working className={stageCover} title={busy.label} value={busy.value} onCancel={upscale.stop} />;
  }

  return (
    <CompareView
      key={`${file.name}:${scale}`}
      before={before ?? undefined}
      after={after ?? undefined}
      beforeLabel={t.sides.before}
      afterLabel={t.sides.after}
      label={t.compare}
    >
      {cover()}
    </CompareView>
  );
}

function UpscaleResult({ lang, file, upscale, done, busy }: { lang: Lang; file: File; upscale: Upscale; done?: Finished; busy: Busy }) {
  const messages = useMessages();
  const texts = messages.tools["image-upscale"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const { current } = upscale;
  const name = outputName(file.name, file.type, texts.suffix);
  const format = imageFormats[formatOfType(outputType(file.type)) ?? "jpeg"].label;

  return (
    <PanelResult>
      <div aria-live="polite" className="grid min-h-10 content-center gap-1">
        {current?.state === "failed" ? (
          <div role="alert" className="grid gap-2">
            <p className="text-sm text-destructive">{t.failed}</p>
            <Button variant="outline" size="sm" onClick={upscale.retry}>
              {messages.app.retry}
            </Button>
          </div>
        ) : done ? (
          <>
            <p className="text-[15px] font-medium tabular-nums">{dimensions(done.width, done.height, locale)}</p>
            <p className="text-sm text-muted-foreground tabular-nums">
              {format} · {formatBytes(done.blob.size, locale)}
            </p>
            {done.reduced && <p className="text-xs text-muted-foreground">{t.reduced(formatNumber(largestOutput, locale))}</p>}
          </>
        ) : null}
      </div>
      {busy ? (
        <WorkingButton className="w-full" label={busy.label} value={busy.value} />
      ) : (
        <MainButton size="lg" className="w-full" disabled={!done} onClick={() => done && saveBlob(done.blob, name)}>
          <DownloadIcon />
          {t.download}
        </MainButton>
      )}
      {done && (
        <ContinueWith className="w-full justify-center" files={() => [new File([done.blob], name, { type: done.blob.type })]} />
      )}
    </PanelResult>
  );
}
