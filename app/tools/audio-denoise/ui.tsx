import { DownloadIcon, FileMusicIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { JobProgress } from "~/components/job-progress";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { isAbortError, keepMedia, problemOf, releaseMedia } from "~/lib/media/client";
import { mediaProblem } from "~/lib/media/problems";
import { containers, type MediaProblem } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { denoise } from "./denoiser";
import { outputName, type Target, targetOf } from "./logic";

type Side = "before" | "after";
type Source = { file: File; url: string; target: Target };
type Job =
  | { state: "working"; progress: number | null }
  | { state: "done"; blob: Blob; url: string }
  | { state: "problem"; problem: MediaProblem };

const texts = {
  es: {
    hint: "Hecho para voz: notas de voz, llamadas y clases. La música de fondo también se quita.",
    working: "Quitando el ruido…",
    listen: "Escuchar",
    sides: { before: "Original", after: "Sin ruido" },
    download: "Descargar",
    failed: "No se pudo quitar el ruido de este audio.",
  },
  pt: {
    hint: "Feito para voz: áudios, chamadas e aulas. A música de fundo também é removida.",
    working: "Removendo o ruído…",
    listen: "Ouvir",
    sides: { before: "Original", after: "Sem ruído" },
    download: "Baixar",
    failed: "Não foi possível remover o ruído deste áudio.",
  },
  en: {
    hint: "Made for voice: voice notes, calls and lectures. Background music is removed too.",
    working: "Removing the noise…",
    listen: "Listen",
    sides: { before: "Original", after: "Denoised" },
    download: "Download",
    failed: "The noise could not be removed from this audio.",
  },
} satisfies Record<Lang, unknown>;

const sides: Side[] = ["before", "after"];

export default function AudioDenoise({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [source, setSource] = useState<Source>();
  const [job, setJob] = useState<Job>({ state: "working", progress: 0 });
  const [side, setSide] = useState<Side>("after");
  const running = useRef<AbortController | undefined>(undefined);
  const latest = useRef<{ source?: Source; job?: Job }>({});
  const player = useRef<HTMLAudioElement>(null);
  const resume = useRef<{ time: number; playing: boolean } | null>(null);

  useEffect(() => {
    latest.current = { source, job };
  });

  useEffect(
    () => () => {
      running.current?.abort();
      discard(latest.current.source, latest.current.job);
    },
    [],
  );

  function discard(previous?: Source, result?: Job) {
    const element = player.current;
    if (element) {
      element.removeAttribute("src");
      element.load();
    }
    if (previous) URL.revokeObjectURL(previous.url);
    if (result?.state !== "done") return;
    URL.revokeObjectURL(result.url);
    releaseMedia(result.blob);
  }

  async function run(next: Source, controller: AbortController) {
    try {
      const blob = await denoise(next.file, next.target, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (!controller.signal.aborted) setJob({ state: "working", progress });
        },
      });
      if (controller.signal.aborted) {
        releaseMedia(blob);
        return;
      }
      setJob({ state: "done", blob, url: URL.createObjectURL(blob) });
    } catch (error) {
      if (controller.signal.aborted || isAbortError(error)) return;
      setJob({ state: "problem", problem: problemOf(error) });
    }
  }

  function choose(files: File[]) {
    const file = files[0];
    if (!file) return;
    running.current?.abort();
    discard(source, job);
    const next = { file, url: URL.createObjectURL(file), target: targetOf(file.name) };
    const controller = new AbortController();
    running.current = controller;
    setSource(next);
    setSide("after");
    setJob({ state: "working", progress: 0 });
    void run(next, controller);
  }

  function cancel() {
    running.current?.abort();
    running.current = undefined;
    discard(source, job);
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

  const name = outputName(source.file.name, source.target, lang);

  return (
    <div className="grid gap-6">
      <FileList>
        <FileRow icon={<FileMusicIcon />} name={source.file.name} meta={formatBytes(source.file.size, locale)}>
          <FileDrop lang={lang} kind="audio" compact onFiles={choose} />
        </FileRow>
      </FileList>
      {job.state === "working" && <JobProgress lang={lang} label={t.working} value={job.progress} onCancel={cancel} />}
      {job.state === "problem" && (
        <p role="alert" className="text-sm text-destructive">
          {job.problem === "failed" ? t.failed : mediaProblem(lang, job.problem, "audio")}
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
              src={side === "after" ? job.url : source.url}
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
