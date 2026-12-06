import { DownloadIcon, FileMusicIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { JobProgress } from "~/components/job-progress";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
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
  const { ui: t, suffix } = messages.tools["audio-denoise"];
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
      <div className="grid gap-3">
        <FileDrop lang={lang} kind="audio" onFiles={choose} />
        <p className="text-sm text-pretty text-muted-foreground">{t.hint}</p>
      </div>
    );
  }

  const name = denoisedName(source.file.name, source.target, suffix);

  return (
    <div className="grid gap-6">
      <FileList>
        <FileRow icon={<FileMusicIcon />} name={source.file.name} meta={formatBytes(source.file.size, locale)}>
          <FileDrop lang={lang} kind="audio" compact onFiles={choose} />
        </FileRow>
      </FileList>
      {job.state === "working" && <JobProgress label={t.working} value={job.progress} onCancel={cancel} />}
      {job.state === "problem" && (
        <p role="alert" className="text-sm text-destructive">
          {job.problem === "failed" ? t.failed : mediaProblem(messages.mediaProblems, job.problem, "audio")}
        </p>
      )}
      {job.state === "done" && (
        <>
          <div className="grid gap-3">
            <span id={`${id}-listen`} className="text-sm font-medium">
              {t.listen}
            </span>
            <SegmentedControl
              aria-labelledby={`${id}-listen`}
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
              className="w-full max-w-xl"
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button size="lg" onClick={() => saveBlob(job.blob, name)}>
              <DownloadIcon />
              {t.download}
            </Button>
            <p className="text-sm text-muted-foreground tabular-nums">
              {containers[source.target].extension.toUpperCase()} · {formatBytes(job.blob.size, locale)}
            </p>
          </div>
          <ContinueWith files={() => [keepMedia(job.blob, name)]} />
        </>
      )}
    </div>
  );
}
