import { useEffect, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, VolumeXIcon } from "~/components/icons";
import { JobProgress } from "~/components/job-progress";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { convertMedia, inspectMedia, isAbortError, keepMedia, problemOf, releaseMedia } from "~/lib/media/client";
import { enabledButton, useRefocus } from "~/lib/media/job";
import { mediaProblem } from "~/lib/media/problems";
import type { MediaInfo, MediaProblem } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import { mutePlan } from "./logic";

type Job =
  | { status: "working"; info: MediaInfo | null; progress: number | null }
  | { status: "done"; info: MediaInfo; file: Blob; name: string }
  | { status: "silent"; info: MediaInfo }
  | { status: "failed"; info: MediaInfo | null; problem: MediaProblem };

export default function VideoMute({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<{ id: string; file: File } | null>(null);

  function choose(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  if (!source) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="video" onFiles={choose} />
      </WorkspaceEmpty>
    );
  }
  return <Muter key={source.id} lang={lang} file={source.file} onFiles={choose} />;
}

function Muter({ lang, file, onFiles }: { lang: Lang; file: File; onFiles: (files: File[]) => void }) {
  const messages = useMessages();
  const texts = messages.tools["video-mute"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const [job, setJob] = useState<Job>({ status: "working", info: null, progress: null });
  const download = useRef<HTMLDivElement>(null);
  const previewUrl = useObjectUrl(job.status === "done" ? job.file : file);
  useRefocus(job.status, () => enabledButton(download));

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const { signal } = controller;
    let kept: Blob | null = null;
    async function run() {
      let info: MediaInfo | null = null;
      try {
        info = await inspectMedia(file, { signal });
        if (cancelled) return;
        const plan = mutePlan(info, file.name, t.suffix);
        if ("silent" in plan) {
          setJob({ status: "silent", info });
          return;
        }
        if ("problem" in plan) {
          setJob({ status: "failed", info, problem: plan.problem });
          return;
        }
        const known = info;
        setJob({ status: "working", info: known, progress: null });
        const converted = await convertMedia(file, plan.recipe, {
          signal,
          onProgress: (progress) => {
            if (!cancelled) setJob({ status: "working", info: known, progress });
          },
        });
        if (cancelled) {
          releaseMedia(converted.file);
          return;
        }
        kept = converted.file;
        setJob({ status: "done", info: known, file: converted.file, name: plan.name });
      } catch (error) {
        if (cancelled) return;
        if (!isAbortError(error)) setJob({ status: "failed", info, problem: problemOf(error) });
      }
    }
    void run();
    return () => {
      cancelled = true;
      controller.abort();
      releaseMedia(kept);
    };
  }, [file, t.suffix]);

  const info = job.info;
  const meta = info ? `${formatTime(info.duration, locale)} · ${formatBytes(file.size, locale)}` : t.reading;

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar title={file.name} meta={meta}>
          <FileDrop lang={lang} kind="video" compact onFiles={onFiles} />
        </CanvasBar>
        {job.status === "failed" ? (
          <CanvasProblem icon={<VolumeXIcon />}>{mediaProblem(messages.mediaProblems, job.problem, "video")}</CanvasProblem>
        ) : (
          <div className="grid min-h-60 flex-1 place-items-center overflow-hidden rounded-xl bg-black/90 p-2">
            <video
              key={previewUrl}
              src={previewUrl ?? undefined}
              controls
              playsInline
              preload="metadata"
              className="max-h-[min(58dvh,30rem)] max-w-full rounded-lg"
            />
          </div>
        )}
      </Canvas>
      <Panel aria-label={texts.name}>
        <MemoryWarning neededMb={Math.max(80, Math.round((file.size / 1048576) * 2))} />
        <PanelResult className="border-t-0 pt-0">
          <div ref={download} className="grid gap-3">
            {job.status === "working" && info && <JobProgress label={t.working} value={job.progress} />}
            {job.status === "silent" && <p className="text-sm text-muted-foreground">{t.silent}</p>}
            {job.status === "failed" && (
              <p role="alert" className="text-sm text-pretty text-destructive">
                {mediaProblem(messages.mediaProblems, job.problem, "video")}
              </p>
            )}
            {job.status === "done" && (
              <>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {job.name} · {formatBytes(job.file.size, locale)}
                </p>
                <MainButton size="lg" className="w-full" onClick={() => saveBlob(job.file, job.name)}>
                  <DownloadIcon />
                  {t.download}
                </MainButton>
                <ContinueWith className="w-full justify-center" files={() => [keepMedia(job.file, job.name)]} />
              </>
            )}
          </div>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
