import { DownloadIcon, FileMusicIcon, FileVideoCameraIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { JobProgress } from "~/components/job-progress";
import { ModelStatus } from "~/components/model-status";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { saveBlob } from "~/lib/download";
import { isKind } from "~/lib/file-kinds";
import { withExtension } from "~/lib/files";
import { ui } from "~/lib/i18n";
import { isAbortError, problemOf, releaseMedia } from "~/lib/media/client";
import { mediaProblem } from "~/lib/media/problems";
import type { MediaProblem } from "~/lib/media/types";
import { useModel } from "~/lib/model";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import { type Choice, choices, formats, joinText, languageName, paragraphs, type Segment, transcriptFile } from "./logic";
import { downloadSize, openTranscriber, readAudio } from "./transcriber";

type Audio = { state: "reading"; progress: number | null } | { state: "ready"; audio: Blob; duration: number } | { state: "problem"; problem: MediaProblem };
type Run = { state: "waiting" | "running" | "stopped" | "done" | "failed"; segments: Segment[]; reached: number; detected?: string };

const texts = {
  es: {
    language: "Idioma del audio",
    choices: { auto: "Detectar automáticamente", es: "Español", pt: "Português", en: "English" },
    detected: (name: string) => `Detectado: ${name}`,
    reading: "Leyendo el audio…",
    transcribing: (done: string, total: string) => `Transcribiendo… ${done} de ${total}`,
    stopped: (at: string) => `Transcripción detenida en ${at}.`,
    resume: "Continuar",
    failed: "No se pudo transcribir el audio.",
    silent: "No se escuchó ninguna voz en este audio.",
    finished: "Transcripción lista.",
    transcript: "Transcripción",
    download: (format: string) => `Descargar ${format}`,
    subtitles: "SRT y VTT son subtítulos con tiempos.",
  },
  pt: {
    language: "Idioma do áudio",
    choices: { auto: "Detectar automaticamente", es: "Español", pt: "Português", en: "English" },
    detected: (name: string) => `Detectado: ${name}`,
    reading: "Lendo o áudio…",
    transcribing: (done: string, total: string) => `Transcrevendo… ${done} de ${total}`,
    stopped: (at: string) => `Transcrição interrompida em ${at}.`,
    resume: "Continuar",
    failed: "Não foi possível transcrever o áudio.",
    silent: "Nenhuma voz foi ouvida neste áudio.",
    finished: "Transcrição pronta.",
    transcript: "Transcrição",
    download: (format: string) => `Baixar ${format}`,
    subtitles: "SRT e VTT são legendas com tempos.",
  },
  en: {
    language: "Audio language",
    choices: { auto: "Detect automatically", es: "Español", pt: "Português", en: "English" },
    detected: (name: string) => `Detected: ${name}`,
    reading: "Reading the audio…",
    transcribing: (done: string, total: string) => `Transcribing… ${done} of ${total}`,
    stopped: (at: string) => `Transcription stopped at ${at}.`,
    resume: "Continue",
    failed: "The audio could not be transcribed.",
    silent: "No speech was heard in this audio.",
    finished: "Transcript ready.",
    transcript: "Transcript",
    download: (format: string) => `Download ${format}`,
    subtitles: "SRT and VTT are subtitles with timings.",
  },
} satisfies Record<Lang, unknown>;

const fresh: Run = { state: "waiting", segments: [], reached: 0 };

export default function AudioTranscribe({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [file, setFile] = useState<File>();
  const [audio, setAudio] = useState<Audio>({ state: "reading", progress: 0 });
  const [choice, setChoice] = useState<Choice>(lang);
  const [run, setRun] = useState<Run>(fresh);
  const reading = useRef<AbortController | undefined>(undefined);
  const stored = useRef<Blob | undefined>(undefined);
  const job = useRef<{ ticket: number; stop: () => void } | undefined>(undefined);
  const tickets = useRef(0);
  const transcriber = useModel({ open: openTranscriber, size: downloadSize, needed: file !== undefined });
  const { model } = transcriber;

  useEffect(
    () => () => {
      reading.current?.abort();
      job.current?.stop();
      releaseMedia(stored.current);
    },
    [],
  );

  useEffect(() => {
    if (model.state === "ready" && audio.state === "ready" && run.state === "waiting") start(audio.audio, run, choice);
  }, [model.state, audio, run, choice]);

  function halt() {
    job.current?.stop();
    job.current = undefined;
    tickets.current += 1;
  }

  function start(source: Blob, from: Run, language: Choice) {
    const engine = transcriber.engine.current;
    if (!engine) return;
    const ticket = ++tickets.current;
    const current = (update: (previous: Run) => Run) => {
      if (tickets.current === ticket) setRun(update);
    };
    setRun({ ...from, state: "running" });
    const task = engine.transcribe({
      audio: source,
      from: from.reached,
      language: language === "auto" ? (from.detected ?? null) : language,
      onLanguage: (detected) => current((previous) => ({ ...previous, detected })),
      onProgress: (reached) => current((previous) => ({ ...previous, reached: Math.max(previous.reached, reached) })),
      onSegments: (segments, reached) =>
        current((previous) => ({ ...previous, segments: [...previous.segments, ...segments], reached })),
    });
    job.current = { ticket, stop: task.stop };
    void task.done.then((outcome) => {
      if (tickets.current !== ticket) return;
      job.current = undefined;
      current((previous) =>
        "problem" in outcome
          ? { ...previous, state: "failed" }
          : { ...previous, reached: outcome.reached, state: outcome.stopped ? "stopped" : "done" },
      );
    });
  }

  async function read(next: File, controller: AbortController) {
    try {
      const result = await readAudio(next, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (!controller.signal.aborted) setAudio({ state: "reading", progress });
        },
      });
      if (controller.signal.aborted) {
        releaseMedia(result.audio);
        return;
      }
      stored.current = result.audio;
      setAudio({ state: "ready", ...result });
    } catch (error) {
      if (controller.signal.aborted || isAbortError(error)) return;
      setAudio({ state: "problem", problem: problemOf(error) });
    }
  }

  function clear() {
    halt();
    reading.current?.abort();
    reading.current = undefined;
    releaseMedia(stored.current);
    stored.current = undefined;
    setRun(fresh);
  }

  function choose(files: File[]) {
    const next = files[0];
    if (!next) return;
    clear();
    const controller = new AbortController();
    reading.current = controller;
    setFile(next);
    setAudio({ state: "reading", progress: 0 });
    void read(next, controller);
  }

  function cancel() {
    clear();
    transcriber.stop();
    setFile(undefined);
  }

  function stop() {
    halt();
    setRun((previous) => ({ ...previous, state: "stopped" }));
  }

  function changeLanguage(next: Choice) {
    if (next === choice) return;
    halt();
    setChoice(next);
    setRun(fresh);
  }

  function resume() {
    if (audio.state === "ready") start(audio.audio, run, choice);
  }

  if (!file) {
    return (
      <div className="grid gap-3">
        <FileDrop lang={lang} kind="media" onFiles={choose} />
        <ModelStatus lang={lang} model={model} size={transcriber.size} onRetry={transcriber.retry} />
      </div>
    );
  }

  const video = isKind(file, "video");
  const duration = audio.state === "ready" ? audio.duration : null;
  const text = joinText(run.segments);
  const finished = run.state === "done" || run.state === "stopped";
  const meta = [
    duration === null ? null : formatTime(duration, locale),
    choice === "auto" && run.detected ? t.detected(languageName(run.detected, lang)) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  function status() {
    if (audio.state === "problem") {
      return (
        <p role="alert" className="text-sm text-destructive">
          {mediaProblem(lang, audio.problem, video ? "video" : "audio")}
        </p>
      );
    }
    if (model.state !== "ready") {
      return <ModelStatus lang={lang} model={model} size={transcriber.size} onRetry={transcriber.retry} onCancel={cancel} />;
    }
    if (audio.state === "reading") return <JobProgress lang={lang} label={t.reading} value={audio.progress} onCancel={cancel} />;
    if (run.state === "failed") {
      return (
        <div role="alert" className="grid justify-items-start gap-3">
          <p className="text-sm text-destructive">{t.failed}</p>
          <Button variant="outline" onClick={resume}>
            {ui[lang].retry}
          </Button>
        </div>
      );
    }
    if (run.state === "stopped") {
      return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <p className="text-sm text-muted-foreground tabular-nums">{t.stopped(formatTime(run.reached, locale))}</p>
          <Button variant="outline" onClick={resume}>
            {t.resume}
          </Button>
        </div>
      );
    }
    if (run.state === "done") return run.segments.length === 0 ? <p className="text-sm text-muted-foreground">{t.silent}</p> : null;
    const total = duration ?? 0;
    return (
      <JobProgress
        lang={lang}
        label={t.transcribing(formatTime(Math.min(run.reached, total), locale), formatTime(total, locale))}
        value={total > 0 ? Math.min(1, run.reached / total) : null}
        onCancel={stop}
      />
    );
  }

  return (
    <div className="grid gap-6">
      <div className="grid justify-items-start gap-2">
        <Label htmlFor={`${id}-language`}>{t.language}</Label>
        <Select
          items={choices.map((value) => ({ value, label: t.choices[value] }))}
          value={choice}
          onValueChange={(next) => next && changeLanguage(next)}
        >
          <SelectTrigger id={`${id}-language`} className="w-60">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {choices.map((value) => (
              <SelectItem key={value} value={value}>
                {t.choices[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <FileList>
        <FileRow icon={video ? <FileVideoCameraIcon /> : <FileMusicIcon />} name={file.name} meta={meta || null}>
          <FileDrop lang={lang} kind="media" compact onFiles={choose} />
        </FileRow>
      </FileList>
      {status()}
      {finished && run.segments.length > 0 && (
        <div className="grid gap-2">
          <div className="flex flex-wrap gap-2">
            <CopyButton lang={lang} value={text} />
            {formats.map((format) => (
              <Button
                key={format}
                variant="outline"
                aria-label={t.download(format.toUpperCase())}
                onClick={() => saveBlob(transcriptFile(run.segments, format), withExtension(file.name, format))}
              >
                <DownloadIcon />
                {format.toUpperCase()}
              </Button>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">{t.subtitles}</p>
        </div>
      )}
      {run.segments.length > 0 && (
        <section aria-label={t.transcript} className="grid gap-4 rounded-xl border p-4 text-[15px] leading-relaxed text-pretty sm:p-6">
          {paragraphs(run.segments).map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </section>
      )}
      <p aria-live="polite" className="sr-only">
        {run.state === "done" ? (run.segments.length > 0 ? t.finished : t.silent) : ""}
      </p>
    </div>
  );
}
