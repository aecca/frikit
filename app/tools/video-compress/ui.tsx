import { cn } from "cn";
import { type Ref, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, FilmIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { formatBytes, outputName } from "~/lib/files";
import { canProcessVideo, convertMedia, isAbortError, keepMedia, problemOf, releaseMedia } from "~/lib/media/client";
import { useMediaJob, useRefocus } from "~/lib/media/job";
import { mediaProblem } from "~/lib/media/problems";
import { type SourceState, useVideoSource } from "~/lib/media/source";
import type { MediaProblem, VideoMedia } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import { useSlow } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import { useLinkedOptions } from "~/lib/tool-options";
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
      <WorkspaceEmpty>
        <p role="alert" className="max-w-xl py-6 text-center text-pretty">
          {mediaProblem(messages.mediaProblems, "browser", "video")}
        </p>
      </WorkspaceEmpty>
    );
  }
  if (!source) {
    return (
      <WorkspaceEmpty>
        <div ref={drop} className="w-full">
          <FileDrop lang={lang} kind="video" onFiles={choose} />
        </div>
      </WorkspaceEmpty>
    );
  }
  return <Compressor key={source.id} lang={lang} file={source.file} onFiles={choose} onReset={restart} />;
}

function Actions({
  ref,
  job,
  file,
  worthIt,
  status,
  onStart,
  onReset,
}: {
  ref: Ref<HTMLDivElement>;
  job: Job;
  file: File;
  worthIt: boolean;
  status: string;
  onStart: () => void;
  onReset: () => void;
}) {
  const t = useMessages().tools["video-compress"].ui;
  return (
    <div ref={ref} className="grid gap-2.5">
      <p
        aria-live="polite"
        className={cn(
          "text-sm text-pretty",
          job.status === "failed" ? "text-destructive" : job.status === "idle" ? "text-muted-foreground" : "text-foreground",
        )}
      >
        {status}
      </p>
      {job.status === "working" ? (
        <WorkingButton label={t.working} value={job.progress || null} />
      ) : job.status === "done" ? (
        <>
          <MainButton size="lg" className="w-full" onClick={() => saveBlob(job.file, outputName(file.name, "mp4", t.suffix))}>
            <DownloadIcon />
            {t.download}
          </MainButton>
          <Button size="sm" variant="outline" className="w-full" onClick={onReset}>
            {t.again}
          </Button>
        </>
      ) : job.status === "bigger" ? (
        <Button size="lg" variant="outline" className="w-full" onClick={onReset}>
          {t.again}
        </Button>
      ) : (
        <MainButton size="lg" className="w-full" disabled={!worthIt} onClick={onStart}>
          {t.compress}
        </MainButton>
      )}
    </div>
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
  const texts = messages.tools["video-compress"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const source = compressible(useVideoSource(file));
  const slow = useSlow(source.status === "loading");
  const [picked, setPicked] = useLinkedOptions("video-compress", {
    keys: ["level"],
    start: ({ level }): Partial<Choice> => (level ? { preset: level } : {}),
    link: (choice) => ({ level: choice.preset }),
  });
  const [job, setJob] = useState<Job>({ status: "idle" });
  const media = useMediaJob();
  const actions = useRef<HTMLDivElement>(null);
  const settings = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const sourceUrl = useObjectUrl(file);
  const outputUrl = useObjectUrl(job.status === "done" ? job.file : null);
  const percent = useMemo(() => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }), [locale]);
  useRefocus(
    `${source.status}:${job.status}`,
    () =>
      actions.current?.querySelector<HTMLElement>("button:enabled") ??
      stage.current?.querySelector<HTMLElement>("button:enabled") ??
      settings.current?.querySelector<HTMLElement>("[data-checked]"),
  );

  if (source.status !== "ready") {
    return (
      <Workspace>
        <Canvas aria-label={file.name}>
          <CanvasBar title={file.name} meta={source.status === "problem" ? undefined : t.reading}>
            <FileDrop lang={lang} kind="video" compact onFiles={onFiles} />
          </CanvasBar>
          {source.status === "problem" ? (
            <CanvasProblem icon={<FilmIcon />}>{mediaProblem(messages.mediaProblems, source.problem, "video")}</CanvasProblem>
          ) : (
            <div className="flex min-h-56 flex-1 flex-col @2xl/main:min-h-(--stage-h)">
              {slow && <Working className="flex-1" title={t.reading} />}
            </div>
          )}
        </Canvas>
      </Workspace>
    );
  }

  const info = source.info;
  const { preset, resolution } = { ...initialChoice(info), ...picked };
  const choices = resolutionChoices(info.video);
  const options: Resolution[] = ["original", ...choices];
  const plan = compressPlan(info, preset, resolution);
  const lighter = presetIds.some((other) => options.some((size) => compressPlan(info, other, size).worthIt));
  const working = job.status === "working";
  const left = job.status === "working" ? secondsLeft((job.now - job.started) / 1000, job.progress) : null;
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

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar
          title={file.name}
          meta={`${formatTime(info.duration, locale)} · ${dimensions(info.video.width, info.video.height)} · ${bytes(file.size)}`}
        >
          <FileDrop lang={lang} kind="video" compact onFiles={onFiles} />
        </CanvasBar>
        {working ? (
          <div ref={stage} className="flex min-h-80 flex-1 flex-col overflow-hidden rounded-xl bg-card shadow-raise ring-1 ring-border @2xl/main:min-h-(--stage-h)">
            <Working
              className="flex-1"
              title={t.working}
              detail={left === null ? undefined : t.left(roundedLeft(left))}
              value={job.progress || null}
              onCancel={cancel}
            />
          </div>
        ) : (
          <div className="grid min-h-60 flex-1 place-items-center overflow-hidden rounded-xl bg-black/90 p-2 @2xl/main:min-h-(--stage-h)">
            <video
              key={outputUrl ?? sourceUrl}
              src={(outputUrl ?? sourceUrl) ?? undefined}
              controls
              playsInline
              preload="metadata"
              className="max-h-[min(58dvh,30rem)] max-w-full rounded-lg @2xl/main:max-h-[calc(var(--stage-h)-1rem)]"
            />
          </div>
        )}
      </Canvas>
      <Panel aria-label={texts.name}>
        <MemoryWarning neededMb={Math.max(120, Math.round((file.size / 1048576) * 3))} />
        <div ref={settings} inert={working} className={cn("grid gap-5", working && "opacity-50")}>
          <PanelGroup label={t.quality} labelId={`${id}-quality`}>
            <SegmentedControl
              aria-labelledby={`${id}-quality`}
              value={preset}
              onValueChange={(next) => choose({ preset: next })}
              options={presetIds.map((value) => ({ value, label: t.presets[value] }))}
            />
          </PanelGroup>
          {choices.length > 0 && (
            <PanelGroup label={t.resolution} labelId={`${id}-resolution`}>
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
            </PanelGroup>
          )}
        </div>
        <PanelResult>
          <Actions
            ref={actions}
            job={job}
            file={file}
            worthIt={plan.worthIt}
            status={statusText()}
            onStart={start}
            onReset={onReset}
          />
          {job.status === "done" && (
            <ContinueWith
              className="w-full justify-center"
              files={() => [keepMedia(job.file, outputName(file.name, "mp4", t.suffix))]}
            />
          )}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
