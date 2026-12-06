import { DownloadIcon, ImageIcon, ImageOffIcon } from "lucide-react";
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { JobProgress } from "~/components/job-progress";
import { ModelStatus } from "~/components/model-status";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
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

type Side = "before" | "after";
type Picture =
  | { state: "reading" }
  | { state: "ready"; bitmap: ImageBitmap; preview: Blob }
  | { state: "unreadable" };
type Result =
  | { state: "working"; done: number; total: number }
  | { state: "done"; blob: Blob; width: number; height: number; reduced: boolean }
  | { state: "failed" };

const sides: Side[] = ["before", "after"];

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

function Comparison({
  id,
  side,
  onSide,
  before,
  after,
  width,
  height,
}: {
  id: string;
  side: Side;
  onSide: (side: Side) => void;
  before: string | null;
  after: string | null;
  width: number;
  height: number;
}) {
  const t = useMessages().tools["image-upscale"].ui;
  const viewer = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = viewer.current;
    if (!element || !after) return;
    element.scrollLeft = (element.scrollWidth - element.clientWidth) / 2;
    element.scrollTop = (element.scrollHeight - element.clientHeight) / 2;
  }, [after]);

  return (
    <div className="grid gap-3">
      <span id={id} className="text-sm font-medium">
        {t.compare}
      </span>
      <SegmentedControl
        aria-labelledby={id}
        value={side}
        onValueChange={onSide}
        options={sides.map((value) => ({ value, label: t.sides[value] }))}
      />
      <div
        ref={viewer}
        role="region"
        tabIndex={0}
        aria-label={t.sides[side]}
        className="h-80 overflow-auto overscroll-contain rounded-xl bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/20 sm:h-[28rem]"
      >
        <div className="flex min-h-full w-max min-w-full items-center justify-center">
          <img
            src={(side === "after" ? after : before) ?? undefined}
            alt=""
            width={width}
            height={height}
            draggable={false}
            className="max-w-none"
            style={{ width, height }}
          />
        </div>
      </div>
    </div>
  );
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
  const [side, setSide] = useState<Side>("after");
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
    const task = engine.upscale(copy, steps, outputType(file.type), (done, total) => update({ state: "working", done, total }));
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
    setSide("after");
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
      <div className="grid gap-3">
        <FileDrop lang={lang} kind="image" onFiles={choose} />
        <ModelStatus lang={lang} model={model} size={upscaler.size} onRetry={upscaler.retry} />
      </div>
    );
  }

  const dimensions = (width: number, height: number) => `${formatNumber(width, locale)} × ${formatNumber(height, locale)} px`;
  const offered = size ? scalesFor(size.width, size.height) : [];
  const name = outputName(file.name, file.type, texts.suffix);
  const format = imageFormats[formatOfType(outputType(file.type)) ?? "jpeg"].label;

  function status() {
    if (picture.state === "unreadable") {
      return (
        <p role="alert" className="text-sm text-destructive">
          {t.unreadable}
        </p>
      );
    }
    if (size && !allowed) {
      return (
        <p role="alert" className="text-sm text-destructive">
          {t.tooLarge(formatNumber(largestOutput, locale))}
        </p>
      );
    }
    if (model.state !== "ready") {
      return <ModelStatus lang={lang} model={model} size={upscaler.size} onRetry={upscaler.retry} onCancel={cancel} />;
    }
    if (current?.state === "failed") {
      return (
        <div role="alert" className="grid justify-items-start gap-3">
          <p className="text-sm text-destructive">{t.failed}</p>
          <Button variant="outline" onClick={retry}>
            {messages.app.retry}
          </Button>
        </div>
      );
    }
    if (done || !ready) return null;
    const progress = current?.state === "working" && current.total > 0 ? current.done / current.total : 0;
    return <JobProgress label={t.working} value={progress} onCancel={stop} />;
  }

  return (
    <div className="grid gap-6">
      {offered.length > 1 && (
        <div className="grid justify-items-start gap-2">
          <span id={`${id}-scale`} className="text-sm font-medium">
            {t.scale}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-scale`}
            value={String(scale) as `${Scale}`}
            onValueChange={(next) => changeScale(Number(next) as Scale)}
            options={offered.map((value) => ({ value: String(value) as `${Scale}`, label: `×${value}` }))}
          />
        </div>
      )}
      <FileList>
        <FileRow
          icon={picture.state === "unreadable" ? <ImageOffIcon /> : <ImageIcon />}
          preview={previewUrl ?? undefined}
          name={file.name}
          meta={size ? dimensions(size.width, size.height) : formatBytes(file.size, locale)}
        >
          <FileDrop lang={lang} kind="image" compact onFiles={choose} />
        </FileRow>
      </FileList>
      {status()}
      {done && ready && (
        <>
          <Comparison
            id={`${id}-compare`}
            side={side}
            onSide={setSide}
            before={previewUrl}
            after={shown}
            width={done.width}
            height={done.height}
          />
          <div className="grid gap-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button size="lg" onClick={() => saveBlob(done.blob, name)}>
                <DownloadIcon />
                {t.download}
              </Button>
              <p className="text-sm text-muted-foreground tabular-nums">
                {format} · {dimensions(done.width, done.height)} · {formatBytes(done.blob.size, locale)}
              </p>
            </div>
            {done.reduced && <p className="text-sm text-muted-foreground">{t.reduced(formatNumber(largestOutput, locale))}</p>}
          </div>
          <ContinueWith files={() => [new File([done.blob], name, { type: done.blob.type })]} />
        </>
      )}
      <p aria-live="polite" className="sr-only">
        {done ? t.finished : ""}
      </p>
    </div>
  );
}
