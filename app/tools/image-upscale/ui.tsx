import { DownloadIcon, ImageOffIcon, LoaderCircleIcon } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { CompareView } from "~/components/compare-view";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { JobProgress } from "~/components/job-progress";
import { MemoryWarning } from "~/components/memory-warning";
import { ModelStatus } from "~/components/model-status";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { isHeif } from "~/lib/codecs/types";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { decodeImage, encodeCanvas, formatOfType, imageFormats, paint } from "~/lib/image";
import { useModel } from "~/lib/model";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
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

export default function ImageUpscale({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const texts = messages.tools["image-upscale"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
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
  const upscaler = useModel({
    open: openUpscaler,
    size: downloadSize,
    needed: file !== undefined && picture.state !== "unreadable" && (!size || allowed),
  });
  const { model } = upscaler;
  const current = results[scale];
  const done = current?.state === "done" ? current : undefined;
  const previewUrl = useObjectUrl(ready?.preview ?? null);
  const shown = useObjectUrl(done?.blob ?? null);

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

  if (!file) {
    return (
      <WorkspaceEmpty className="gap-3">
        <FileDrop lang={lang} kind="image" onFiles={choose} />
        <ModelStatus lang={lang} model={model} size={upscaler.size} onRetry={upscaler.retry} />
      </WorkspaceEmpty>
    );
  }

  const dimensions = (width: number, height: number) => `${formatNumber(width, locale)} × ${formatNumber(height, locale)} px`;
  const offered = size ? scalesFor(size.width, size.height) : [];
  const name = outputName(file.name, file.type, texts.suffix);
  const format = imageFormats[formatOfType(outputType(file.type)) ?? "jpeg"].label;
  const working = current?.state === "working";
  const progress = working && current.total > 0 ? current.done / current.total : 0;

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar
          title={file.name}
          meta={
            done && size
              ? `${dimensions(size.width, size.height)} → ${dimensions(done.width, done.height)}`
              : size
                ? dimensions(size.width, size.height)
                : formatBytes(file.size, locale)
          }
        >
          <FileDrop lang={lang} kind="image" compact onFiles={choose} />
        </CanvasBar>

        {model.state !== "ready" && picture.state !== "unreadable" && (!size || allowed) && (
          <ModelStatus lang={lang} model={model} size={upscaler.size} onRetry={upscaler.retry} onCancel={cancel} />
        )}

        {picture.state === "unreadable" ? (
          <CanvasProblem icon={<ImageOffIcon />}>{t.unreadable}</CanvasProblem>
        ) : size && !allowed ? (
          <CanvasProblem icon={<ImageOffIcon />}>{t.tooLarge(formatNumber(largestOutput, locale))}</CanvasProblem>
        ) : (
          <div className="relative flex flex-1 flex-col gap-3">
            {working && <JobProgress label={t.working} value={progress} onCancel={stop} />}
            <CompareView
              key={`${file.name}:${scale}`}
              before={previewUrl ?? undefined}
              after={shown ?? undefined}
              beforeLabel={t.sides.before}
              afterLabel={t.sides.after}
              label={t.compare}
            />
          </div>
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        <MemoryWarning neededMb={scale === 4 ? 320 : 140} />
        {offered.length > 0 && (
          <PanelGroup label={t.scale} labelId={`${id}-scale`}>
            <SegmentedControl
              aria-labelledby={`${id}-scale`}
              value={String(scale) as `${Scale}`}
              onValueChange={(nextScale) => changeScale(Number(nextScale) as Scale)}
              options={offered.map((value) => ({ value: String(value) as `${Scale}`, label: `×${value}` }))}
            />
          </PanelGroup>
        )}

        <PanelResult>
          <div aria-live="polite" className="grid min-h-10 content-center gap-1">
            {current?.state === "failed" ? (
              <div role="alert" className="grid gap-2">
                <p className="text-sm text-destructive">{t.failed}</p>
                <Button variant="outline" size="sm" onClick={retry}>
                  {messages.app.retry}
                </Button>
              </div>
            ) : done ? (
              <>
                <p className="text-[15px] font-medium tabular-nums">{dimensions(done.width, done.height)}</p>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {format} · {formatBytes(done.blob.size, locale)}
                </p>
                {done.reduced && <p className="text-xs text-muted-foreground">{t.reduced(formatNumber(largestOutput, locale))}</p>}
              </>
            ) : working || picture.state === "reading" ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderCircleIcon aria-hidden className="size-4 animate-spin" />
                {t.working}
              </p>
            ) : null}
          </div>
          <Button size="lg" className="w-full" disabled={!done} onClick={() => done && saveBlob(done.blob, name)}>
            <DownloadIcon />
            {t.download}
          </Button>
          {done && (
            <ContinueWith
              className="w-full justify-center"
              files={() => [new File([done.blob], name, { type: done.blob.type })]}
            />
          )}
        </PanelResult>
      </Panel>
      <p aria-live="polite" className="sr-only">
        {done ? t.finished : ""}
      </p>
    </Workspace>
  );
}
