import { cn } from "cn";
import { DownloadIcon, ImagePlayIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ClipEditor, ClipHeader } from "~/components/clip-editor";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { JobProgress } from "~/components/job-progress";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { canProcessVideo, createGif, isAbortError, keepMedia, problemOf } from "~/lib/media/client";
import { mediaProblem } from "~/lib/media/problems";
import type { Span } from "~/lib/media/timeline";
import type { MediaProblem, VideoMedia } from "~/lib/media/types";
import { type SourceState, useVideoSource } from "~/lib/media/video-source";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import {
  defaultWidth,
  fitSpan,
  gifDimensions,
  gifHeight,
  gifName,
  gifQuality,
  longestSpan,
  memoryBudget,
  openingSpan,
  rateChoices,
  widthChoices,
} from "./logic";

const texts = {
  es: {
    size: "Tamaño",
    sizeUnit: "píxeles de ancho",
    smoothness: "Fluidez",
    rateUnit: "imágenes por segundo",
    longest: (seconds: string) => `Con este tamaño y fluidez, el GIF puede durar hasta ${seconds} s.`,
    create: "Crear GIF",
    update: "Actualizar GIF",
    reading: "Preparando las imágenes…",
    encoding: "Creando el GIF…",
    download: "Descargar",
    smaller: "Prueba con una parte más corta o un tamaño menor.",
    result: "Tu GIF",
  },
  pt: {
    size: "Tamanho",
    sizeUnit: "pixels de largura",
    smoothness: "Fluidez",
    rateUnit: "quadros por segundo",
    longest: (seconds: string) => `Com este tamanho e fluidez, o GIF pode durar até ${seconds} s.`,
    create: "Criar GIF",
    update: "Atualizar GIF",
    reading: "Preparando os quadros…",
    encoding: "Criando o GIF…",
    download: "Baixar",
    smaller: "Tente um trecho mais curto ou um tamanho menor.",
    result: "Seu GIF",
  },
  en: {
    size: "Size",
    sizeUnit: "pixels wide",
    smoothness: "Smoothness",
    rateUnit: "frames per second",
    longest: (seconds: string) => `At this size and smoothness, the GIF can be up to ${seconds} s long.`,
    create: "Create GIF",
    update: "Update GIF",
    reading: "Preparing the frames…",
    encoding: "Creating the GIF…",
    download: "Download",
    smaller: "Try a shorter part or a smaller size.",
    result: "Your GIF",
  },
};

type Source = { id: string; file: File };
type Result = { key: string; blob: Blob; url: string; name: string; width: number; height: number };
type Job = { state: "idle" } | { state: "working"; progress: number | null } | { state: "failed"; problem: MediaProblem };

const readingShare = 0.7;

export default function VideoToGif({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<Source | null>(null);

  function open(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  if (!source) return <FileDrop lang={lang} kind="video" onFiles={open} />;
  return <GifMaker key={source.id} lang={lang} file={source.file} onFiles={open} />;
}

function usable(state: SourceState): SourceState {
  if (state.status !== "ready") return state;
  if (!canProcessVideo()) return { status: "problem", problem: "browser" };
  if (!state.info.video.canDecode) return { status: "problem", problem: "video-codec" };
  return state;
}

function GifMaker({ lang, file, onFiles }: { lang: Lang; file: File; onFiles: (files: File[]) => void }) {
  const state = usable(useVideoSource(file));
  return (
    <div className="grid gap-6">
      <ClipHeader lang={lang} file={file} state={state} onFiles={onFiles} />
      {state.status === "ready" && <GifEditor lang={lang} file={file} info={state.info} />}
    </div>
  );
}

function deviceMemory() {
  return (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
}

function GifEditor({ lang, file, info }: { lang: Lang; file: File; info: VideoMedia }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const widths = widthChoices(info.video.width);
  const rates = rateChoices(info.video.frameRate);
  const [budget] = useState(() => memoryBudget(deviceMemory()));
  const [width, setWidth] = useState(() => defaultWidth(widths, info.video));
  const [fps, setFps] = useState(rates[0]);
  const longest = longestSpan(width, gifHeight(width, info.video), fps, budget);
  const [span, setSpan] = useState<Span>(() => openingSpan(info.duration, longest));
  const [shortened, setShortened] = useState(false);
  const [job, setJob] = useState<Job>({ state: "idle" });
  const [result, setResult] = useState<Result>();
  const running = useRef<AbortController | null>(null);
  const kept = useRef<Result | undefined>(undefined);
  const key = `${span[0]}:${span[1]}:${width}:${fps}`;
  const fresh = result?.key === key;

  useEffect(() => {
    return () => {
      running.current?.abort();
      if (kept.current) URL.revokeObjectURL(kept.current.url);
    };
  }, []);

  function choose(nextWidth: number, nextFps: number) {
    setWidth(nextWidth);
    setFps(nextFps);
    const nextLongest = longestSpan(nextWidth, gifHeight(nextWidth, info.video), nextFps, budget);
    const fitted = fitSpan(span, nextLongest);
    setShortened(fitted[1] !== span[1]);
    setSpan(fitted);
  }

  function changeSpan(next: Span) {
    setShortened(false);
    setSpan(next);
  }

  async function create() {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    const done = { key, name: gifName(file.name) };
    const fallback = { width, height: gifHeight(width, info.video) };
    setJob({ state: "working", progress: 0 });
    try {
      const blob = await createGif(
        file,
        { start: span[0], end: span[1], width, fps, quality: gifQuality },
        {
          signal: controller.signal,
          onProgress: (progress) => {
            if (!controller.signal.aborted) setJob({ state: "working", progress });
          },
        },
      );
      const size = gifDimensions(new Uint8Array(await blob.slice(0, 10).arrayBuffer())) ?? fallback;
      if (controller.signal.aborted) return;
      if (kept.current) URL.revokeObjectURL(kept.current.url);
      kept.current = { ...done, ...size, blob, url: URL.createObjectURL(blob) };
      setResult(kept.current);
      setJob({ state: "idle" });
    } catch (error) {
      if (controller.signal.aborted || isAbortError(error)) return;
      setJob({ state: "failed", problem: problemOf(error) });
    } finally {
      if (running.current === controller) running.current = null;
    }
  }

  function cancel() {
    running.current?.abort();
    running.current = null;
    setJob({ state: "idle" });
  }

  const progress = job.state === "working" ? job.progress : null;

  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <ClipEditor
          lang={lang}
          file={file}
          info={info}
          span={span}
          onSpanChange={changeSpan}
          minLength={0.2}
          maxLength={longest}
          loop
          muted
        />
        {longest < info.duration && (
          <p aria-live="polite" className={cn("text-sm tabular-nums", shortened ? "text-foreground" : "text-muted-foreground")}>
            {t.longest(formatNumber(longest, locale, 1))}
          </p>
        )}
      </div>
      {(widths.length > 1 || rates.length > 1) && (
        <div className="flex flex-wrap items-end gap-x-10 gap-y-5">
          {widths.length > 1 && (
            <div className="grid gap-2">
              <span id={`${id}-size`} className="text-sm font-medium">
                {t.size}
              </span>
              <div className="flex items-center gap-3">
                <SegmentedControl
                  aria-labelledby={`${id}-size ${id}-size-unit`}
                  value={String(width)}
                  onValueChange={(value) => choose(Number(value), fps)}
                  options={widths.map((value) => ({ value: String(value), label: formatNumber(value, locale) }))}
                />
                <span id={`${id}-size-unit`} className="text-sm text-muted-foreground">
                  {t.sizeUnit}
                </span>
              </div>
            </div>
          )}
          {rates.length > 1 && (
            <div className="grid gap-2">
              <span id={`${id}-rate`} className="text-sm font-medium">
                {t.smoothness}
              </span>
              <div className="flex items-center gap-3">
                <SegmentedControl
                  aria-labelledby={`${id}-rate ${id}-rate-unit`}
                  value={String(fps)}
                  onValueChange={(value) => choose(width, Number(value))}
                  options={rates.map((value) => ({ value: String(value), label: formatNumber(value, locale) }))}
                />
                <span id={`${id}-rate-unit`} className="text-sm text-muted-foreground">
                  {t.rateUnit}
                </span>
              </div>
            </div>
          )}
        </div>
      )}
      <div className="grid gap-4">
        {job.state === "working" ? (
          <JobProgress
            lang={lang}
            label={progress === null ? t.encoding : t.reading}
            value={progress === null ? null : Math.min(1, progress / readingShare)}
            onCancel={cancel}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button size="lg" variant={fresh ? "outline" : "default"} disabled={fresh} onClick={create}>
              <ImagePlayIcon />
              {result ? t.update : t.create}
            </Button>
            {job.state === "failed" && (
              <p role="alert" className="text-sm text-destructive">
                {mediaProblem(lang, job.problem, "video")}
                {job.problem === "failed" && ` ${t.smaller}`}
              </p>
            )}
          </div>
        )}
        {result && (
          <div className="grid gap-1">
            <div
              className={cn(
                "grid place-items-center rounded-xl bg-muted p-4 transition-opacity sm:p-6",
                !fresh && "opacity-40",
              )}
            >
              <img
                src={result.url}
                alt={t.result}
                width={result.width}
                height={result.height}
                className="h-auto max-h-80 w-auto max-w-full"
              />
            </div>
            <FileList>
              <FileRow
                icon={<ImagePlayIcon />}
                name={result.name}
                meta={`${formatNumber(result.width, locale)} × ${formatNumber(result.height, locale)} px · ${formatBytes(result.blob.size, locale)}`}
              >
                <Button variant={fresh ? "default" : "outline"} onClick={() => saveBlob(result.blob, result.name)}>
                  <DownloadIcon />
                  {t.download}
                </Button>
              </FileRow>
            </FileList>
          </div>
        )}
        {result && <ContinueWith files={() => [keepMedia(result.blob, result.name)]} />}
      </div>
    </div>
  );
}
