import { useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { AudioLinesIcon, DownloadIcon } from "~/components/icons";
import { JobProgress } from "~/components/job-progress";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { isAbortError, keepMedia, problemOf, releaseMedia } from "~/lib/media/client";
import { useMediaJob } from "~/lib/media/job";
import { mediaProblem } from "~/lib/media/problems";
import { containers, type MediaProblem } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { denoise } from "./denoiser";
import { denoisedName, type Target, targetOf } from "./logic";

type Side = "before" | "after";
type Source = { file: File; target: Target };
type Job =
  | { state: "working"; progress: number | null }
  | { state: "done"; blob: Blob }
  | { state: "problem"; problem: MediaProblem };

const sides: Side[] = ["before", "after"];

export default function AudioDenoise({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const texts = messages.tools["audio-denoise"];
  const { ui: t, suffix } = texts;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [source, setSource] = useState<Source>();
  const [job, setJob] = useState<Job>({ state: "working", progress: 0 });
  const [side, setSide] = useState<Side>("after");
  const media = useMediaJob();
  const sourceUrl = useObjectUrl(source?.file ?? null);
  const resultUrl = useObjectUrl(job.state === "done" ? job.blob : null);
  const player = useRef<HTMLAudioElement>(null);
  const resume = useRef<{ time: number; playing: boolean } | null>(null);

  async function run(next: Source, signal: AbortSignal) {
    try {
      const blob = await denoise(next.file, next.target, {
        signal,
        onProgress: (progress) => {
          if (!signal.aborted) setJob({ state: "working", progress });
        },
      });
      if (signal.aborted) {
        releaseMedia(blob);
        return;
      }
      media.keep(blob);
      setJob({ state: "done", blob });
    } catch (error) {
      if (signal.aborted || isAbortError(error)) return;
      setJob({ state: "problem", problem: problemOf(error) });
    }
  }

  function choose(files: File[]) {
    const file = files[0];
    if (!file) return;
    media.keep(null);
    const next = { file, target: targetOf(file.name) };
    const signal = media.start();
    setSource(next);
    setSide("after");
    setJob({ state: "working", progress: 0 });
    void run(next, signal);
  }

  function cancel() {
    media.cancel();
    media.keep(null);
    setSource(undefined);
  }

  function listen(next: Side) {
    const element = player.current;
    resume.current = element ? { time: element.currentTime, playing: !element.paused } : null;
    setSide(next);
  }

  function restore() {
    const element = player.current;
    const saved = resume.current;
    resume.current = null;
    if (!element || !saved) return;
    element.currentTime = Math.min(saved.time, Number.isFinite(element.duration) ? element.duration : saved.time);
    if (saved.playing) void element.play().catch(() => undefined);
  }

  if (!source) {
    return (
      <WorkspaceEmpty className="gap-3">
        <FileDrop lang={lang} kind="audio" onFiles={choose} />
        <p className="text-center text-sm text-pretty text-muted-foreground">{t.hint}</p>
      </WorkspaceEmpty>
    );
  }

  const name = denoisedName(source.file.name, source.target, suffix);

  return (
    <Workspace>
      <Canvas aria-label={source.file.name}>
        <CanvasBar title={source.file.name} meta={formatBytes(source.file.size, locale)}>
          <FileDrop lang={lang} kind="audio" compact onFiles={choose} />
        </CanvasBar>
        {job.state === "problem" ? (
          <CanvasProblem icon={<AudioLinesIcon />}>
            {job.problem === "failed" ? t.failed : mediaProblem(messages.mediaProblems, job.problem, "audio")}
          </CanvasProblem>
        ) : (
          <div className="grid min-h-56 flex-1 place-items-center p-4">
            <div className="grid w-full max-w-lg gap-4 rounded-2xl border bg-card p-5">
              <div className="flex items-center gap-2 text-sm font-medium">
                <AudioLinesIcon aria-hidden className="size-4 text-muted-foreground" />
                <span className="truncate">{source.file.name}</span>
              </div>
              {job.state === "working" ? (
                <JobProgress label={t.working} value={job.progress} onCancel={cancel} />
              ) : (
                <audio
                  ref={player}
                  src={(side === "after" ? resultUrl : sourceUrl) ?? undefined}
                  controls
                  preload="metadata"
                  onLoadedMetadata={restore}
                  className="w-full"
                />
              )}
            </div>
          </div>
        )}
      </Canvas>
      <Panel aria-label={texts.name}>
        <MemoryWarning neededMb={Math.max(100, Math.round((source.file.size / 1048576) * 4))} />
        {job.state === "done" && (
          <PanelGroup label={t.listen} labelId={`${id}-listen`}>
            <SegmentedControl
              aria-labelledby={`${id}-listen`}
              value={side}
              onValueChange={listen}
              options={sides.map((value) => ({ value, label: t.sides[value] }))}
            />
          </PanelGroup>
        )}
        <PanelResult className={job.state !== "done" ? "border-t-0 pt-0" : undefined}>
          {job.state === "done" && (
            <>
              <p className="text-sm text-muted-foreground tabular-nums">
                {containers[source.target].extension.toUpperCase()} · {formatBytes(job.blob.size, locale)}
              </p>
              <MainButton size="lg" className="w-full" onClick={() => saveBlob(job.blob, name)}>
                <DownloadIcon />
                {t.download}
              </MainButton>
              <ContinueWith className="w-full justify-center" files={() => [keepMedia(job.blob, name)]} />
            </>
          )}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
