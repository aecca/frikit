import { DownloadIcon, FileVideoCameraIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { JobProgress } from "~/components/job-progress";
import { Button } from "~/components/ui/button";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { convertMedia, inspectMedia, isAbortError, keepMedia, problemOf, releaseMedia } from "~/lib/media/client";
import { mediaProblem } from "~/lib/media/problems";
import type { MediaInfo, MediaProblem } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import { mutePlan } from "./logic";

const texts = {
  es: {
    reading: "Leyendo…",
    working: "Quitando el audio…",
    silent: "Este video ya no tiene sonido.",
    download: "Descargar",
    suffix: "-sin-audio",
  },
  pt: {
    reading: "Lendo…",
    working: "Removendo o áudio…",
    silent: "Este vídeo já está sem som.",
    download: "Baixar",
    suffix: "-sem-audio",
  },
  en: {
    reading: "Reading…",
    working: "Removing the audio…",
    silent: "This video already has no sound.",
    download: "Download",
    suffix: "-no-audio",
  },
} satisfies Record<Lang, Record<string, string>>;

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

  if (!source) return <FileDrop lang={lang} kind="video" onFiles={choose} />;
  return <Muter key={source.id} lang={lang} file={source.file} onFiles={choose} />;
}

function Muter({ lang, file, onFiles }: { lang: Lang; file: File; onFiles: (files: File[]) => void }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const [job, setJob] = useState<Job>({ status: "working", info: null, progress: null });
  const download = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let kept: Blob | null = null;
    async function run() {
      let info: MediaInfo | null = null;
      try {
        info = await inspectMedia(file, { signal });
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
            if (!signal.aborted) setJob({ status: "working", info: known, progress });
          },
        });
        if (signal.aborted) {
          releaseMedia(converted.file);
          return;
        }
        kept = converted.file;
        setJob({ status: "done", info: known, file: converted.file, name: plan.name });
      } catch (error) {
        if (signal.aborted || isAbortError(error)) return;
        setJob({ status: "failed", info, problem: problemOf(error) });
      }
    }
    void run();
    return () => {
      controller.abort();
      releaseMedia(kept);
    };
  }, [file, t.suffix]);

  useEffect(() => {
    if (job.status === "done" && document.activeElement === document.body) download.current?.querySelector("button")?.focus();
  }, [job.status]);

  const info = job.info;
  const meta = info ? `${formatTime(info.duration, locale)} · ${formatBytes(file.size, locale)}` : t.reading;

  return (
    <div className="grid gap-6">
      <FileList>
        <FileRow icon={<FileVideoCameraIcon />} name={file.name} meta={meta}>
          <FileDrop lang={lang} kind="video" compact onFiles={onFiles} />
        </FileRow>
      </FileList>
      {job.status === "working" && info && <JobProgress lang={lang} label={t.working} value={job.progress} />}
      {job.status === "silent" && <p className="text-sm text-muted-foreground">{t.silent}</p>}
      {job.status === "failed" && (
        <p role="alert" className="text-sm text-pretty text-destructive">
          {mediaProblem(lang, job.problem, "video")}
        </p>
      )}
      {job.status === "done" && (
        <div ref={download} className="grid gap-4">
          <FileList>
            <FileRow
              icon={<FileVideoCameraIcon />}
              name={job.name}
              meta={`${formatTime(job.info.duration, locale)} · ${formatBytes(job.file.size, locale)}`}
            >
              <Button onClick={() => saveBlob(job.file, job.name)}>
                <DownloadIcon />
                {t.download}
              </Button>
            </FileRow>
          </FileList>
          <ContinueWith files={() => [keepMedia(job.file, job.name)]} />
        </div>
      )}
    </div>
  );
}
