import { cn } from "cn";
import { DownloadIcon } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { JobProgress } from "~/components/job-progress";
import { MemoryWarning } from "~/components/memory-warning";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { VideoIcon } from "~/components/video-icon";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { formatBytes, outputName } from "~/lib/files";
import { canProcessVideo, convertMedia, isAbortError, keepMedia, problemOf, releaseMedia } from "~/lib/media/client";
import { useMediaJob, useRefocus } from "~/lib/media/job";
import { mediaProblem } from "~/lib/media/problems";
import { type SourceState, useVideoSource } from "~/lib/media/source";
import { videoThumbnail } from "~/lib/media/thumbnail";
import type { MediaProblem, VideoMedia } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import {
  compressPlan,
  initialChoice,
  type Preset,
  presetIds,
  type Resolution,
  resolutionChoices,
  roundedLeft,
  savedShare,
  scaledSize,
  secondsLeft,
} from "./logic";

type Job =
  | { status: "idle" }
  | { status: "working"; progress: number | null; started: number; now: number }
  | { status: "done"; file: Blob; audioDropped: boolean }
  | { status: "bigger" }
  | { status: "failed"; problem: MediaProblem };

type Choice = { preset: Preset; resolution: Resolution };

function compressible(state: SourceState<VideoMedia>): SourceState<VideoMedia> {
  return state.status === "ready" && !state.info.video.canDecode ? { status: "problem", problem: "video-codec" } : state;
}

function dimensions(width: number, height: number) {
  return `${width} × ${height}`;
}

export default function VideoCompress({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const capable = useBrowserValue(canProcessVideo, true);
  const [source, setSource] = useState<{ id: string; file: File } | null>(null);
  const drop = useRef<HTMLDivElement>(null);

  function choose(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  function restart() {
    flushSync(() => setSource(null));
    drop.current?.querySelector("button")?.focus();
  }

  if (!capable) {
    return (
      <p role="alert" className="max-w-xl py-6 text-pretty">
        {mediaProblem(messages.mediaProblems, "browser", "video")}
      </p>
    );
  }
  if (!source) {
    return (
      <div ref={drop}>
        <FileDrop lang={lang} kind="video" onFiles={choose} />
      </div>
    );
  }
  return <Compressor key={source.id} lang={lang} file={source.file} onFiles={choose} onReset={restart} />;
}

function Header({
  lang,
  file,
  source,
  onFiles,
}: {
  lang: Lang;
  file: File;
  source: SourceState<VideoMedia>;
  onFiles: (files: File[]) => void;
}) {
  const messages = useMessages();
  const locale = useNumberLocale(lang);
  const info = source.status === "ready" ? source.info : null;
  const [thumbnail, setThumbnail] = useState<Blob | null>(null);
  const preview = useObjectUrl(thumbnail);

  useEffect(() => {
    if (!info) return;
    const controller = new AbortController();
    videoThumbnail(file, info, controller.signal).then(
      (blob) => {
        if (!controller.signal.aborted) setThumbnail(blob);
      },
      () => undefined,
    );
    return () => controller.abort();
  }, [file, info]);

  const meta =
    source.status === "problem" ? (
      <span className="text-destructive">{mediaProblem(messages.mediaProblems, source.problem, "video")}</span>
    ) : info ? (
      `${formatTime(info.duration, locale)} · ${dimensions(info.video.width, info.video.height)} · ${formatBytes(file.size, locale)}`
    ) : (
      messages.tools["video-compress"].ui.reading
    );

  return (
    <FileList>
      <FileRow preview={preview ?? undefined} icon={<VideoIcon />} name={file.name} meta={meta}>
        <FileDrop lang={lang} kind="video" compact onFiles={onFiles} />
      </FileRow>
    </FileList>
  );
}

function Compressor({
  lang,
  file,
  onFiles,
  onReset,
}: {
  lang: Lang;
  file: File;
  onFiles: (files: File[]) => void;
  onReset: () => void;
}) {
  const messages = useMessages();
  const t = messages.tools["video-compress"].ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const source = compressible(useVideoSource(file));
  const [picked, setPicked] = useState<Partial<Choice>>({});
  const [job, setJob] = useState<Job>({ status: "idle" });
  const media = useMediaJob();
  const actions = useRef<HTMLDivElement>(null);
  const settings = useRef<HTMLDivElement>(null);
  const percent = useMemo(() => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }), [locale]);
  useRefocus(
    `${source.status}:${job.status}`,
    () => actions.current?.querySelector<HTMLElement>("button:enabled") ?? settings.current?.querySelector<HTMLElement>("[data-checked]"),
  );

  const header = <Header lang={lang} file={file} source={source} onFiles={onFiles} />;
  if (source.status !== "ready") return <div className="grid gap-6">{header}</div>;

  const info = source.info;
  const { preset, resolution } = { ...initialChoice(info), ...picked };
  const choices = resolutionChoices(info.video);
  const options: Resolution[] = ["original", ...choices];
  const plan = compressPlan(info, preset, resolution);
  const lighter = presetIds.some((other) => options.some((size) => compressPlan(info, other, size).worthIt));
  const working = job.status === "working";
  const bytes = (value: number) => formatBytes(value, locale);
  const share = (after: number) => percent.format(savedShare(file.size, after));
  const shortName = (value: Resolution) => (value === "original" ? t.original : `${value}p`);

  function choose(next: Partial<Choice>) {
    media.keep(null);
    setJob({ status: "idle" });
    setPicked((current) => ({ ...current, ...next }));
  }

  async function start() {
    media.keep(null);
    const signal = media.start();
    const started = performance.now();
    setJob({ status: "working", progress: null, started, now: started });
    try {
      const output = await convertMedia(file, plan.recipe, {
        signal,
        onProgress: (progress) => {
          if (!signal.aborted) setJob({ status: "working", progress, started, now: performance.now() });
        },
      });
      if (signal.aborted) {
        releaseMedia(output.file);
        return;
      }
      if (output.file.size >= file.size) {
        releaseMedia(output.file);
        setJob({ status: "bigger" });
        return;
      }
      media.keep(output.file);
      setJob({ status: "done", file: output.file, audioDropped: output.audioDropped });
    } catch (error) {
      if (!signal.aborted && !isAbortError(error)) setJob({ status: "failed", problem: problemOf(error) });
    }
  }

  function cancel() {
    media.cancel();
    setJob({ status: "idle" });
  }

  const resolutionLabel = (value: Resolution) => {
    const { size } = scaledSize(info.video, value);
    return (
      <>
        <span>{shortName(value)}</span>
        <span className="text-muted-foreground">{dimensions(size.width, size.height)}</span>
      </>
    );
  };

  function statusText() {
    if (job.status === "done") {
      const done = t.done(bytes(job.file.size), share(job.file.size));
      return job.audioDropped ? `${done} ${messages.mediaProblems.audioDropped}` : done;
    }
    if (job.status === "bigger") return t.bigger;
    if (job.status === "failed") return mediaProblem(messages.mediaProblems, job.problem, "video");
    if (job.status === "working") return "";
    if (plan.worthIt) return t.estimate(bytes(plan.bytes), share(plan.bytes));
    return lighter ? `${t.noGain} ${t.lighter}` : t.noGain;
  }

  const left = job.status === "working" ? secondsLeft((job.now - job.started) / 1000, job.progress) : null;

  return (
    <div className="grid gap-6">
      {header}
      <MemoryWarning neededMb={Math.max(120, Math.round((file.size / 1048576) * 3))} />
      <div ref={settings} inert={working} className={cn("flex flex-wrap items-end gap-x-8 gap-y-5", working && "opacity-50")}>
        <div className="grid gap-2">
          <span id={`${id}-quality`} className="text-sm leading-none font-medium">
            {t.quality}
          </span>
          <div className="flex h-10 items-center">
            <SegmentedControl
              aria-labelledby={`${id}-quality`}
              value={preset}
              onValueChange={(next) => choose({ preset: next })}
              options={presetIds.map((value) => ({ value, label: t.presets[value] }))}
            />
          </div>
        </div>
        {choices.length > 0 && (
          <div className="grid w-full gap-2 sm:w-60">
            <Label htmlFor={`${id}-resolution`}>{t.resolution}</Label>
            <Select
              items={options.map((value) => ({ value: String(value), label: shortName(value) }))}
              value={String(resolution)}
              onValueChange={(value: string | null) => {
                if (value) choose({ resolution: value === "original" ? "original" : Number(value) });
              }}
            >
              <SelectTrigger id={`${id}-resolution`} className="w-full">
                <SelectValue className="min-w-0 gap-2">{resolutionLabel(resolution)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {options.map((value) => (
                  <SelectItem key={String(value)} value={String(value)} label={shortName(value)}>
                    {() => resolutionLabel(value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      <div ref={actions} className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {job.status === "working" ? (
          <div className="w-full">
            <JobProgress
              label={left === null ? t.working : `${t.working} ${t.left(roundedLeft(left))}`}
              value={job.progress}
              onCancel={cancel}
            />
          </div>
        ) : job.status === "done" ? (
          <>
            <Button size="lg" onClick={() => saveBlob(job.file, outputName(file.name, "mp4", t.suffix))}>
              <DownloadIcon />
              {t.download}
            </Button>
            <Button size="lg" variant="outline" onClick={onReset}>
              {t.again}
            </Button>
          </>
        ) : job.status === "bigger" ? (
          <Button size="lg" variant="outline" onClick={onReset}>
            {t.again}
          </Button>
        ) : (
          <Button size="lg" disabled={!plan.worthIt} onClick={start}>
            {t.compress}
          </Button>
        )}
        <p
          aria-live="polite"
          className={cn(
            "text-sm text-pretty",
            job.status === "failed" ? "text-destructive" : job.status === "idle" ? "text-muted-foreground" : "text-foreground",
          )}
        >
          {statusText()}
        </p>
      </div>
      {job.status === "done" && (
        <ContinueWith files={() => [keepMedia(job.file, outputName(file.name, "mp4", t.suffix))]} />
      )}
    </div>
  );
}
