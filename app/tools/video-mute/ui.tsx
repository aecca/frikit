import { useEffect, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, VolumeXIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { convertMedia, inspectMedia, isAbortError, keepMedia, problemOf, releaseMedia } from "~/lib/media/client";
import { mainButton, useRefocus } from "~/lib/media/job";
import { mediaProblem } from "~/lib/media/problems";
import type { MediaInfo, MediaProblem } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import { useSlow } from "~/lib/paint";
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
  const canvas = useRef<HTMLElement>(null);
  const previewUrl = useObjectUrl(job.status === "done" ? job.file : file);
  useRefocus(job.status, () => mainButton(canvas));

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
  const value = job.status === "working" && job.progress ? job.progress : null;
  const slow = useSlow(job.status === "working");

  function actions(wide: boolean) {
    if (job.status === "working") {
      return <WorkingButton className={wide ? "h-9 w-64" : "h-10 min-w-0 flex-1"} label={info ? t.working : t.reading} value={value} />;
    }
    if (job.status === "silent") return <p className="text-sm text-muted-foreground">{t.silent}</p>;
    if (job.status !== "done") return null;
    const { file: muted, name } = job;
    return (
      <>
        <ContinueWith className={wide ? undefined : "h-10"} files={() => [keepMedia(muted, name)]} />
        <MainButton size={wide ? "default" : "lg"} className={wide ? undefined : "min-w-0 flex-1"} onClick={() => saveBlob(muted, name)}>
          <DownloadIcon />
          {t.download}
        </MainButton>
      </>
    );
  }

  const bar = job.status === "failed" ? null : actions(false);

  return (
    <Workspace>
      <Canvas ref={canvas} aria-label={file.name} className="@2xl/main:col-span-2">
        <CanvasBar title={file.name} meta={job.status === "done" ? `${meta} → ${formatBytes(job.file.size, locale)}` : meta}>
          <FileDrop lang={lang} kind="video" compact onFiles={onFiles} />
          {job.status !== "failed" && (
            <>
              <span aria-hidden className="mx-1.5 hidden h-5 w-px bg-border @2xl/main:block" />
              <div className="hidden items-center gap-2 @2xl/main:flex">{actions(true)}</div>
            </>
          )}
        </CanvasBar>
        <MemoryWarning neededMb={Math.max(80, Math.round((file.size / 1048576) * 2))} />
        {job.status === "failed" ? (
          <CanvasProblem icon={<VolumeXIcon />}>{mediaProblem(messages.mediaProblems, job.problem, "video")}</CanvasProblem>
        ) : slow ? (
          <div className="flex min-h-80 flex-1 flex-col overflow-hidden rounded-xl bg-card shadow-raise ring-1 ring-border @2xl/main:h-(--stage-h) @2xl/main:flex-none">
            <Working className="flex-1" title={info ? t.working : t.reading} value={value} />
          </div>
        ) : (
          <div className="grid min-h-60 flex-1 place-items-center overflow-hidden rounded-xl bg-black/90 p-2 @2xl/main:h-(--stage-h) @2xl/main:flex-none">
            <video
              key={previewUrl}
              src={previewUrl ?? undefined}
              controls
              playsInline
              preload="metadata"
              className="max-h-[min(58dvh,30rem)] max-w-full rounded-lg @2xl/main:max-h-[calc(var(--stage-h)-1rem)]"
            />
          </div>
        )}
        {bar && (
          <div className="sticky bottom-0 z-20 -mx-(--gutter) -mb-4 flex items-center gap-2 border-t bg-background px-(--gutter) py-3 @2xl/main:hidden">
            {bar}
          </div>
        )}
      </Canvas>
    </Workspace>
  );
}
