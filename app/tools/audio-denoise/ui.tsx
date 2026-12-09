import { useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { AudioLinesIcon, DownloadIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Workspace, WorkspaceEmpty } from "~/components/workspace";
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

  function actions(wide: boolean) {
    if (job.state === "working") {
      return (
        <WorkingButton
          className={wide ? "h-9 w-64" : "h-10 min-w-0 flex-1"}
          label={t.working}
          value={job.progress === null || job.progress === 0 ? null : job.progress}
        />
      );
    }
    if (job.state !== "done") return null;
    const { blob } = job;
    return (
      <>
        <ContinueWith className={wide ? undefined : "h-10"} files={() => [keepMedia(blob, name)]} />
        <MainButton size={wide ? "default" : "lg"} className={wide ? undefined : "min-w-0 flex-1"} onClick={() => saveBlob(blob, name)}>
          <DownloadIcon />
          {t.download}
        </MainButton>
      </>
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={source.file.name} className="@2xl/main:col-span-2">
        <CanvasBar title={source.file.name} meta={formatBytes(source.file.size, locale)}>
          <FileDrop lang={lang} kind="audio" compact onFiles={choose} />
          {job.state !== "problem" && (
            <>
              <span aria-hidden className="mx-1.5 hidden h-5 w-px bg-border @2xl/main:block" />
              <div className="hidden items-center gap-2 @2xl/main:flex">{actions(true)}</div>
            </>
          )}
        </CanvasBar>
        <MemoryWarning neededMb={Math.max(100, Math.round((source.file.size / 1048576) * 4))} />
        {job.state === "problem" ? (
          <CanvasProblem icon={<AudioLinesIcon />}>
            {job.problem === "failed" ? t.failed : mediaProblem(messages.mediaProblems, job.problem, "audio")}
          </CanvasProblem>
        ) : (
          <div className="flex min-h-80 flex-1 flex-col overflow-hidden rounded-xl bg-card shadow-raise ring-1 ring-border @2xl/main:min-h-(--stage-h)">
            {job.state === "working" ? (
              <Working
                className="flex-1"
                title={t.working}
                value={job.progress === null || job.progress === 0 ? null : job.progress}
                onCancel={cancel}
              />
            ) : (
              <div className="m-auto grid w-full max-w-xl justify-items-center gap-5 p-6">
                <SegmentedControl
                  aria-label={t.listen}
                  value={side}
                  onValueChange={listen}
                  options={sides.map((value) => ({ value, label: t.sides[value] }))}
                />
                <audio
                  ref={player}
                  src={(side === "after" ? resultUrl : sourceUrl) ?? undefined}
                  controls
                  preload="metadata"
                  onLoadedMetadata={restore}
                  className="w-full"
                />
                <p className="text-sm text-muted-foreground tabular-nums">
                  {containers[source.target].extension.toUpperCase()} · {formatBytes(job.blob.size, locale)}
                </p>
              </div>
            )}
          </div>
        )}
        {job.state !== "problem" && (
          <div className="sticky bottom-0 z-20 -mx-(--gutter) -mb-4 flex items-center gap-2 border-t bg-background px-(--gutter) py-3 @2xl/main:hidden">
            {actions(false)}
          </div>
        )}
      </Canvas>
    </Workspace>
  );
}
