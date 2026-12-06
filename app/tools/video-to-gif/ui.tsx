import { cn } from "cn";
import { DownloadIcon, FilmIcon, ImagePlayIcon } from "lucide-react";
import { useId, useState } from "react";
import { ClipEditor } from "~/components/clip-editor";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { JobProgress } from "~/components/job-progress";
import { MemoryWarning } from "~/components/memory-warning";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { canProcessVideo, createGif, isAbortError, keepMedia, problemOf } from "~/lib/media/client";
import { useMediaJob } from "~/lib/media/job";
import { mediaProblem } from "~/lib/media/problems";
import { type SourceState, useVideoSource } from "~/lib/media/source";
import type { Span } from "~/lib/media/timeline";
import type { MediaProblem, VideoMedia } from "~/lib/media/types";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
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

type Source = { id: string; file: File };
type Result = { key: string; blob: Blob; name: string; width: number; height: number };
type Job = { state: "idle" } | { state: "working"; progress: number | null } | { state: "failed"; problem: MediaProblem };

const readingShare = 0.7;

export default function VideoToGif({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<Source | null>(null);

  function open(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  if (!source) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="video" onFiles={open} />
      </WorkspaceEmpty>
    );
  }
  return <GifMaker key={source.id} lang={lang} file={source.file} onFiles={open} />;
}

function usable(state: SourceState<VideoMedia>): SourceState<VideoMedia> {
  if (state.status !== "ready") return state;
  if (!canProcessVideo()) return { status: "problem", problem: "browser" };
  if (!state.info.video.canDecode) return { status: "problem", problem: "video-codec" };
  return state;
}

function GifMaker({ lang, file, onFiles }: { lang: Lang; file: File; onFiles: (files: File[]) => void }) {
  const messages = useMessages();
  const locale = useNumberLocale(lang);
  const state = usable(useVideoSource(file));

  if (state.status !== "ready") {
    return (
      <Workspace>
        <Canvas aria-label={file.name}>
          <CanvasBar title={file.name} meta={formatBytes(file.size, locale)}>
            <FileDrop lang={lang} kind="video" compact onFiles={onFiles} />
          </CanvasBar>
          {state.status === "problem" ? (
            <CanvasProblem icon={<FilmIcon />}>{mediaProblem(messages.mediaProblems, state.problem, "video")}</CanvasProblem>
          ) : (
            <div className="grid min-h-56 flex-1 place-items-center text-sm text-muted-foreground">
              {messages.components.clipEditor.reading}
            </div>
          )}
        </Canvas>
      </Workspace>
    );
  }
  return <GifEditor lang={lang} file={file} info={state.info} onFiles={onFiles} />;
}

function deviceMemory() {
  return (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
}

function GifEditor({ lang, file, info, onFiles }: { lang: Lang; file: File; info: VideoMedia; onFiles: (files: File[]) => void }) {
  const messages = useMessages();
  const texts = messages.tools["video-to-gif"];
  const t = texts.ui;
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
  const url = useObjectUrl(result?.blob ?? null);
  const media = useMediaJob();
  const key = `${span[0]}:${span[1]}:${width}:${fps}`;
  const fresh = result?.key === key;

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
    const signal = media.start();
    const fallback = { width, height: gifHeight(width, info.video) };
    setJob({ state: "working", progress: 0 });
    try {
      const blob = await createGif(
        file,
        { start: span[0], end: span[1], width, fps, quality: gifQuality },
        {
          signal,
          onProgress: (progress) => {
            if (!signal.aborted) setJob({ state: "working", progress });
          },
        },
      );
      const size = gifDimensions(new Uint8Array(await blob.slice(0, 10).arrayBuffer())) ?? fallback;
      if (signal.aborted) return;
      setResult({ key, name: gifName(file.name), ...size, blob });
      setJob({ state: "idle" });
    } catch (error) {
      if (signal.aborted || isAbortError(error)) return;
      setJob({ state: "failed", problem: problemOf(error) });
    }
  }

  function cancel() {
    media.cancel();
    setJob({ state: "idle" });
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar
          title={file.name}
          meta={`${formatTime(info.duration, locale)} · ${info.video.width} × ${info.video.height} · ${formatBytes(file.size, locale)}`}
        >
          <FileDrop lang={lang} kind="video" compact onFiles={onFiles} />
        </CanvasBar>
        <div className="grid gap-4">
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
          {result && (
            <div
              className={cn(
                "grid place-items-center rounded-xl border bg-card p-4 transition-opacity",
                !fresh && "opacity-45",
              )}
            >
              <img
                src={url ?? undefined}
                alt={t.result}
                width={result.width}
                height={result.height}
                className="h-auto max-h-72 w-auto max-w-full rounded-md"
              />
            </div>
          )}
        </div>
      </Canvas>
      <Panel aria-label={texts.name}>
        <MemoryWarning neededMb={Math.max(120, Math.round(budget / 1048576))} />
        {widths.length > 1 && (
          <PanelGroup label={t.size} labelId={`${id}-size`} value={t.sizeUnit}>
            <SegmentedControl
              aria-labelledby={`${id}-size`}
              value={String(width)}
              onValueChange={(value) => choose(Number(value), fps)}
              options={widths.map((value) => ({ value: String(value), label: formatNumber(value, locale) }))}
            />
          </PanelGroup>
        )}
        {rates.length > 1 && (
          <PanelGroup label={t.smoothness} labelId={`${id}-rate`} value={t.rateUnit}>
            <SegmentedControl
              aria-labelledby={`${id}-rate`}
              value={String(fps)}
              onValueChange={(value) => choose(width, Number(value))}
              options={rates.map((value) => ({ value: String(value), label: formatNumber(value, locale) }))}
            />
          </PanelGroup>
        )}
        <PanelResult>
          {job.state === "working" ? (
            <JobProgress
              label={job.progress === null ? t.encoding : t.reading}
              value={job.progress === null ? null : Math.min(1, job.progress / readingShare)}
              onCancel={cancel}
            />
          ) : (
            <Button size="lg" className="w-full" variant={fresh ? "outline" : "default"} disabled={fresh} onClick={create}>
              <ImagePlayIcon />
              {result ? t.update : t.create}
            </Button>
          )}
          {job.state === "failed" && (
            <p role="alert" className="text-sm text-destructive">
              {mediaProblem(messages.mediaProblems, job.problem, "video")}
              {job.problem === "failed" && ` ${t.smaller}`}
            </p>
          )}
          {result && (
            <>
              <p className="text-sm text-muted-foreground tabular-nums">
                {formatNumber(result.width, locale)} × {formatNumber(result.height, locale)} px · {formatBytes(result.blob.size, locale)}
              </p>
              <Button size="lg" className="w-full" variant={fresh ? "default" : "outline"} onClick={() => saveBlob(result.blob, result.name)}>
                <DownloadIcon />
                {t.download}
              </Button>
              <ContinueWith className="w-full justify-center" files={() => [keepMedia(result.blob, result.name)]} />
            </>
          )}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
