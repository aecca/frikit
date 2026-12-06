import { DownloadIcon, FileMusicIcon, PlayIcon, ScissorsIcon, SquareIcon } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { JobProgress } from "~/components/job-progress";
import { TimeField } from "~/components/time-range";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { saveBlob } from "~/lib/download";
import { formatBytes, outputName } from "~/lib/files";
import {
  canProcessAudio,
  convertMedia,
  inspectMedia,
  isAbortError,
  keepMedia,
  MediaError,
  problemOf,
  readWaveform,
  releaseMedia,
} from "~/lib/media/client";
import { mediaProblem } from "~/lib/media/problems";
import { limitSpan, type Span } from "~/lib/media/timeline";
import type { MediaInfo, MediaProblem } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import {
  type Fades,
  fadeLength,
  largeStepFor,
  type Output,
  outputsFor,
  peakScale,
  planFor,
  ringtoneLength,
  sameLabel,
  sourceLabel,
} from "./logic";
import { cutMp3, frameDuration, indexMp3, type Mp3Index } from "./mp3";
import { usePlayer } from "./player";
import { Waveform } from "./waveform";

const texts = {
  es: {
    reading: "Leyendo…",
    selection: "Parte elegida",
    start: "Inicio",
    end: "Fin",
    length: "Duración",
    play: "Escuchar",
    stop: "Detener",
    format: "Formato",
    ringtone: "Tono de iPhone",
    ringtoneNote: "Los tonos de iPhone duran hasta 40 segundos.",
    fadeIn: "Inicio suave",
    fadeOut: "Final suave",
    cut: "Cortar",
    working: "Cortando…",
    download: "Descargar",
    again: "Cortar de nuevo",
    suffix: "-recortado",
    limited:
      "Tu navegador no puede leer el audio de este archivo. Puedes cortarlo, pero sin ver la onda, sin inicio ni final suave y sin cambiarle el formato.",
    unplayable: "Tu navegador no puede reproducir este archivo, pero puedes cortarlo.",
  },
  pt: {
    reading: "Lendo…",
    selection: "Trecho escolhido",
    start: "Início",
    end: "Fim",
    length: "Duração",
    play: "Ouvir",
    stop: "Parar",
    format: "Formato",
    ringtone: "Toque de iPhone",
    ringtoneNote: "Os toques de iPhone duram até 40 segundos.",
    fadeIn: "Início suave",
    fadeOut: "Final suave",
    cut: "Cortar",
    working: "Cortando…",
    download: "Baixar",
    again: "Cortar de novo",
    suffix: "-cortado",
    limited:
      "Seu navegador não consegue ler o áudio deste arquivo. Você pode cortá-lo, mas sem ver a onda, sem início nem final suave e sem mudar o formato.",
    unplayable: "Seu navegador não consegue reproduzir este arquivo, mas você pode cortá-lo.",
  },
  en: {
    reading: "Reading…",
    selection: "Selected part",
    start: "Start",
    end: "End",
    length: "Length",
    play: "Play",
    stop: "Stop",
    format: "Format",
    ringtone: "iPhone ringtone",
    ringtoneNote: "iPhone ringtones can be up to 40 seconds long.",
    fadeIn: "Fade in",
    fadeOut: "Fade out",
    cut: "Trim",
    working: "Trimming…",
    download: "Download",
    again: "Trim again",
    suffix: "-trimmed",
    limited:
      "Your browser can't read the audio in this file. You can still trim it, but without the waveform, without fades and without changing the format.",
    unplayable: "Your browser can't play this file, but you can still trim it.",
  },
};

type Texts = (typeof texts)[Lang];
type Source = { id: string; file: File };
type Inspection = { status: "loading" } | { status: "ready"; info: MediaInfo } | { status: "problem"; problem: MediaProblem };
type Result = { blob: Blob; name: string; duration: number };
type Job =
  | { status: "idle" }
  | { status: "working"; progress: number | null }
  | { status: "done"; result: Result }
  | { status: "failed"; problem: MediaProblem };

const waveformBuckets = 2000;
const quietDelay = 300;
const noFades: Fades = { start: false, end: false };

async function complete({ blob, name, duration }: Result, signal: AbortSignal) {
  const check = await inspectMedia(new File([blob], name), { signal });
  return Boolean(check.audio) && check.duration > duration / 2;
}

export default function AudioTrim({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<Source | null>(null);

  function open(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  if (!source) return <FileDrop lang={lang} kind="audio" onFiles={open} />;
  return <Opened key={source.id} lang={lang} file={source.file} onFiles={open} />;
}

function Header({ lang, file, meta, onFiles }: { lang: Lang; file: File; meta: ReactNode; onFiles: (files: File[]) => void }) {
  return (
    <FileList>
      <FileRow icon={<FileMusicIcon />} name={file.name} meta={meta}>
        <FileDrop lang={lang} kind="audio" compact onFiles={onFiles} />
      </FileRow>
    </FileList>
  );
}

function useInspection(file: File) {
  const [state, setState] = useState<Inspection>({ status: "loading" });
  useEffect(() => {
    const controller = new AbortController();
    inspectMedia(file, { signal: controller.signal }).then(
      (info) => {
        if (!info.audio) setState({ status: "problem", problem: "no-audio" });
        else if (!(info.duration > 0)) setState({ status: "problem", problem: "unreadable" });
        else setState({ status: "ready", info });
      },
      (error: unknown) => {
        if (!isAbortError(error)) setState({ status: "problem", problem: problemOf(error) });
      },
    );
    return () => controller.abort();
  }, [file]);
  return state;
}

function Opened({ lang, file, onFiles }: { lang: Lang; file: File; onFiles: (files: File[]) => void }) {
  const t = texts[lang];
  const inspection = useInspection(file);

  if (inspection.status === "ready") {
    const decodable = canProcessAudio() && Boolean(inspection.info.audio?.canDecode);
    if (outputsFor(inspection.info, file.name, decodable).length > 0) {
      return <Editor lang={lang} file={file} info={inspection.info} canDecode={decodable} onFiles={onFiles} />;
    }
  }

  const problem: MediaProblem | null =
    inspection.status === "problem"
      ? inspection.problem
      : inspection.status === "ready"
        ? canProcessAudio()
          ? "audio-codec"
          : "browser"
        : null;
  return <Header lang={lang} file={file} onFiles={onFiles} meta={problem ? <Problem lang={lang} problem={problem} /> : t.reading} />;
}

function Problem({ lang, problem }: { lang: Lang; problem: MediaProblem }) {
  return <span className="text-destructive">{mediaProblem(lang, problem, "audio")}</span>;
}

function useWaveform(file: File, enabled: boolean) {
  const [peaks, setPeaks] = useState<Float32Array | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    readWaveform(file, waveformBuckets, { signal: controller.signal, onPeaks: (next) => setPeaks(next) }).then(
      setPeaks,
      (error: unknown) => {
        if (isAbortError(error) || controller.signal.aborted) return;
        setPeaks(null);
        setFailed(true);
      },
    );
    return () => controller.abort();
  }, [file, enabled]);
  return { peaks, failed };
}

function useQuiet(active: boolean) {
  const [quiet, setQuiet] = useState(true);
  useEffect(() => {
    setQuiet(true);
    if (!active) return;
    const timer = setTimeout(() => setQuiet(false), quietDelay);
    return () => clearTimeout(timer);
  }, [active]);
  return active && quiet;
}

function Editor({
  lang,
  file,
  info,
  canDecode,
  onFiles,
}: {
  lang: Lang;
  file: File;
  info: MediaInfo;
  canDecode: boolean;
  onFiles: (files: File[]) => void;
}) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const duration = info.duration;
  const waveform = useWaveform(file, canDecode);
  const peaks = waveform.peaks;
  const decodable = canDecode && !waveform.failed;
  const outputs = outputsFor(info, file.name, decodable);
  const [chosen, setOutput] = useState<Output>(outputs[0]);
  const output = outputs.includes(chosen) ? chosen : outputs[0];
  const [span, setSpan] = useState<Span>(() => limitSpan([0, duration], duration));
  const [chosenFades, setFades] = useState<Fades>(noFades);
  const fades = decodable ? chosenFades : noFades;
  const [job, setJob] = useState<Job>({ status: "idle" });
  const root = useRef<HTMLDivElement>(null);
  const playhead = useRef<HTMLSpanElement>(null);
  const controller = useRef<AbortController | null>(null);
  const result = useRef<Blob | null>(null);
  const mp3 = useRef<Promise<Mp3Index | null> | null>(null);
  const maxLength = output === "ringtone" ? ringtoneLength : undefined;
  const fade = fadeLength(span);
  const take = { span, fadeIn: fades.start ? fade : 0, fadeOut: fades.end ? fade : 0 };
  const player = usePlayer(file, take, duration, playhead);
  const toggle = useRef(player.toggle);
  const quiet = useQuiet(job.status === "working");

  useEffect(() => {
    toggle.current = player.toggle;
  });

  useEffect(() => {
    return () => {
      controller.current?.abort();
      releaseMedia(result.current);
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== " " || event.repeat || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (!target || (target !== document.body && !root.current?.contains(target))) return;
      const control =
        'input:not([type="range"]), textarea, select, button, a, [role="button"], [role="checkbox"], [role="radio"], [role="option"], [role="combobox"], [contenteditable="true"]';
      if (target.closest(control)) return;
      event.preventDefault();
      toggle.current();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function reset() {
    controller.current?.abort();
    controller.current = null;
    releaseMedia(result.current);
    result.current = null;
    setJob({ status: "idle" });
  }

  function changeSpan(next: Span, moved: 0 | 1) {
    const limited = limitSpan(next, duration, maxLength, moved);
    if (limited[0] === span[0] && limited[1] === span[1]) return;
    reset();
    setSpan(limited);
  }

  function draw(anchor: number, time: number) {
    changeSpan(time < anchor ? [time, anchor] : [anchor, time], time < anchor ? 1 : 0);
  }

  function pick(time: number) {
    if (Math.abs(time - span[0]) <= Math.abs(time - span[1])) changeSpan([time, span[1]], 0);
    else changeSpan([span[0], time], 1);
  }

  function changeOutput(next: Output) {
    reset();
    setOutput(next);
    if (next === "ringtone") setSpan(limitSpan(span, duration, ringtoneLength, 0));
  }

  function changeFades(next: Fades) {
    reset();
    setFades(next);
  }

  async function framesCut(): Promise<{ blob: Blob; duration: number } | null> {
    mp3.current ??= indexMp3(file).catch(() => null);
    const index = await mp3.current;
    if (!index) return null;
    const indexed = index.offsets.length * frameDuration(index);
    if (Math.abs(indexed - duration) > 1.5 + duration / 100) return null;
    return cutMp3(file, index, span[0], span[1]);
  }

  async function cut() {
    reset();
    player.stop();
    const own = new AbortController();
    controller.current = own;
    setJob({ status: "working", progress: null });
    try {
      let plan = planFor(output, info, file.name, span, fades);
      let done: Result | null = null;
      if (plan?.kind === "frames") {
        const frames = await framesCut();
        if (frames) done = { ...frames, name: outputName(file.name, plan.extension, t.suffix) };
        else plan = planFor(output, info, file.name, span, fades, { frames: false });
      }
      if (!done && plan?.kind === "convert") {
        const trim = plan.recipe.trim ?? { start: 0, end: duration };
        const converted = await convertMedia(file, plan.recipe, {
          signal: own.signal,
          onProgress: (progress) => {
            if (controller.current === own) setJob({ status: "working", progress });
          },
        });
        done = { blob: converted.file, name: outputName(file.name, plan.extension, t.suffix), duration: trim.end - trim.start };
        if (plan.copy && !(await complete(done, own.signal).catch(() => false))) {
          releaseMedia(done.blob);
          throw new MediaError("audio-codec");
        }
      }
      if (controller.current !== own) {
        releaseMedia(done?.blob);
        return;
      }
      controller.current = null;
      if (!done) {
        setJob({ status: "failed", problem: "failed" });
        return;
      }
      result.current = done.blob;
      setJob({ status: "done", result: done });
    } catch (error) {
      if (controller.current !== own || isAbortError(error)) return;
      controller.current = null;
      setJob({ status: "failed", problem: problemOf(error) });
    }
  }

  if (outputs.length === 0) {
    return <Header lang={lang} file={file} onFiles={onFiles} meta={<Problem lang={lang} problem="audio-codec" />} />;
  }

  const options = outputs.map((value) => ({
    value,
    label: value === "same" ? sameLabel(info, file.name) : value === "ringtone" ? t.ringtone : value.toUpperCase(),
  }));

  return (
    <div ref={root} className="grid gap-6">
      <Header
        lang={lang}
        file={file}
        onFiles={onFiles}
        meta={`${formatTime(duration, locale)} · ${formatBytes(file.size, locale)} · ${sourceLabel(info, file.name)}`}
      />
      <div className="grid gap-4">
        <Waveform
          duration={duration}
          value={span}
          onChange={changeSpan}
          onDraw={draw}
          onPick={pick}
          peaks={peaks}
          bare={!decodable}
          scale={peaks ? peakScale(peaks) : 1}
          fades={{ in: take.fadeIn, out: take.fadeOut }}
          locale={locale}
          largeStep={largeStepFor(duration)}
          labels={{ group: t.selection, start: t.start, end: t.end }}
          playhead={playhead}
        />
        <div className="grid grid-cols-2 items-end gap-x-4 gap-y-3 sm:flex sm:flex-wrap">
          <TimeField label={t.start} value={span[0]} locale={locale} onCommit={(seconds) => changeSpan([seconds, span[1]], 0)} />
          <TimeField label={t.end} value={span[1]} locale={locale} onCommit={(seconds) => changeSpan([span[0], seconds], 1)} />
          <p className="self-center text-sm text-muted-foreground tabular-nums sm:self-end sm:pb-2.5">
            {t.length}: {formatTime(span[1] - span[0], locale, 1)}
          </p>
          <Button
            variant="outline"
            size="lg"
            disabled={!player.playable}
            aria-keyshortcuts="Space"
            onClick={player.toggle}
            className="w-32 justify-self-end sm:ml-auto"
          >
            {player.playing ? <SquareIcon className="fill-current" /> : <PlayIcon className="fill-current" />}
            {player.playing ? t.stop : t.play}
          </Button>
        </div>
        {decodable && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Label className="font-normal">
              <Checkbox checked={fades.start} onCheckedChange={(checked) => changeFades({ ...fades, start: checked === true })} />
              {t.fadeIn}
            </Label>
            <Label className="font-normal">
              <Checkbox checked={fades.end} onCheckedChange={(checked) => changeFades({ ...fades, end: checked === true })} />
              {t.fadeOut}
            </Label>
          </div>
        )}
        {(!decodable || !player.playable) && (
          <p className="text-sm text-pretty text-muted-foreground">{decodable ? t.unplayable : t.limited}</p>
        )}
      </div>
      {options.length > 1 && (
        <div className="grid justify-items-start gap-2">
          <span id={`${id}-format`} className="text-sm font-medium">
            {t.format}
          </span>
          <SegmentedControl aria-labelledby={`${id}-format`} value={output} onValueChange={changeOutput} options={options} />
          {output === "ringtone" && <p className="text-sm text-muted-foreground">{t.ringtoneNote}</p>}
        </div>
      )}
      <Action
        lang={lang}
        t={t}
        job={job}
        quiet={quiet}
        locale={locale}
        onCut={cut}
        onCancel={reset}
        onAgain={reset}
      />
    </div>
  );
}

function Action({
  lang,
  t,
  job,
  quiet,
  locale,
  onCut,
  onCancel,
  onAgain,
}: {
  lang: Lang;
  t: Texts;
  job: Job;
  quiet: boolean;
  locale: string;
  onCut: () => void;
  onCancel: () => void;
  onAgain: () => void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const shown = job.status === "working" && quiet ? "starting" : job.status;
  const last = useRef(shown);

  useEffect(() => {
    if (last.current === shown) return;
    last.current = shown;
    if (document.activeElement && document.activeElement !== document.body) return;
    area.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }, [shown]);

  return (
    <div ref={area}>
      {job.status === "working" && !quiet ? (
        <JobProgress lang={lang} label={t.working} value={job.progress} onCancel={onCancel} />
      ) : job.status === "done" ? (
        <div aria-live="polite" className="grid justify-items-start gap-3">
          <div className="w-full">
            <FileList>
              <FileRow
                icon={<FileMusicIcon />}
                name={job.result.name}
                meta={`${formatTime(job.result.duration, locale, 1)} · ${formatBytes(job.result.blob.size, locale)}`}
              >
                <Button onClick={() => saveBlob(job.result.blob, job.result.name)}>
                  <DownloadIcon />
                  {t.download}
                </Button>
              </FileRow>
            </FileList>
          </div>
          <Button variant="outline" onClick={onAgain}>
            <ScissorsIcon />
            {t.again}
          </Button>
          <ContinueWith files={() => [keepMedia(job.result.blob, job.result.name)]} />
        </div>
      ) : (
        <div className="grid justify-items-start gap-3">
          <Button size="lg" disabled={job.status === "working"} onClick={onCut}>
            <ScissorsIcon />
            {t.cut}
          </Button>
          {job.status === "failed" && (
            <p role="alert" className="text-sm text-destructive">
              {mediaProblem(lang, job.problem, "audio")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
