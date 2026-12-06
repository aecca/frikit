import { cn } from "cn";
import { DownloadIcon, FileMusicIcon, MicIcon, PauseIcon, PlayIcon, SquareIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileList, FileRow } from "~/components/file-list";
import { JobProgress } from "~/components/job-progress";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useBrowserValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { convertMedia, isAbortError, keepMedia, releaseMedia } from "~/lib/media/client";
import { extensionOfType, pickType, Recording, recordingName, stopStream } from "~/lib/media/recording";
import { extensionLabel } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import { LevelMeter } from "./level-meter";
import {
  defaultMic,
  type Mic,
  micChoices,
  type MicProblem,
  micProblem,
  type VoiceTarget,
  voiceRecipe,
  voiceTargets,
  voiceTypes,
} from "./logic";

const texts = {
  es: {
    microphone: "Micrófono",
    fallbackMic: (index: number) => `Micrófono ${index}`,
    record: "Grabar",
    ask: "Te pediremos permiso para usar el micrófono.",
    recording: "Grabando",
    paused: "En pausa",
    pause: "Pausar",
    resume: "Continuar",
    stop: "Detener",
    saving: "Preparando el audio…",
    format: "Formato",
    preview: "Escuchar la grabación",
    download: "Descargar",
    again: "Grabar otra vez",
    kept: (target: string, kept: string) => `Tu navegador no pudo crear el ${target}, así que se guarda en ${kept}.`,
    prefix: "grabacion",
    problems: {
      unsupported: "Tu navegador no puede grabar audio. Usa Chrome, Edge, Firefox o Safari actualizados.",
      denied: "No diste permiso para usar el micrófono. Permítelo en los ajustes del sitio, junto a la dirección de la página, y vuelve a intentarlo.",
      system: "Tu equipo no deja que el navegador use el micrófono. Actívalo en la configuración de privacidad del sistema y vuelve a intentarlo.",
      missing: "No encontramos ningún micrófono. Conecta uno y vuelve a intentarlo.",
      busy: "No se pudo usar el micrófono. Cierra las aplicaciones que lo estén usando y vuelve a intentarlo.",
      failed: "No se pudo empezar a grabar. Vuelve a intentarlo.",
    },
  },
  pt: {
    microphone: "Microfone",
    fallbackMic: (index: number) => `Microfone ${index}`,
    record: "Gravar",
    ask: "Vamos pedir permissão para usar o microfone.",
    recording: "Gravando",
    paused: "Em pausa",
    pause: "Pausar",
    resume: "Continuar",
    stop: "Parar",
    saving: "Preparando o áudio…",
    format: "Formato",
    preview: "Ouvir a gravação",
    download: "Baixar",
    again: "Gravar de novo",
    kept: (target: string, kept: string) => `Seu navegador não conseguiu criar o ${target}, então ele fica em ${kept}.`,
    prefix: "gravacao",
    problems: {
      unsupported: "Seu navegador não consegue gravar áudio. Use o Chrome, o Edge, o Firefox ou o Safari atualizados.",
      denied: "Você não deu permissão para usar o microfone. Permita nas configurações do site, ao lado do endereço da página, e tente de novo.",
      system: "Seu computador não deixa o navegador usar o microfone. Ative nas configurações de privacidade do sistema e tente de novo.",
      missing: "Não encontramos nenhum microfone. Conecte um e tente de novo.",
      busy: "Não foi possível usar o microfone. Feche os aplicativos que estiverem usando e tente de novo.",
      failed: "Não foi possível começar a gravar. Tente de novo.",
    },
  },
  en: {
    microphone: "Microphone",
    fallbackMic: (index: number) => `Microphone ${index}`,
    record: "Record",
    ask: "We will ask for permission to use the microphone.",
    recording: "Recording",
    paused: "Paused",
    pause: "Pause",
    resume: "Resume",
    stop: "Stop",
    saving: "Preparing the audio…",
    format: "Format",
    preview: "Listen to the recording",
    download: "Download",
    again: "Record again",
    kept: (target: string, kept: string) => `Your browser could not make the ${target}, so it is saved as ${kept}.`,
    prefix: "recording",
    problems: {
      unsupported: "Your browser cannot record audio. Use an up-to-date Chrome, Edge, Firefox or Safari.",
      denied: "You did not allow the microphone. Allow it in the site settings, next to the page address, and try again.",
      system: "Your computer does not let the browser use the microphone. Turn it on in the system privacy settings and try again.",
      missing: "We could not find a microphone. Connect one and try again.",
      busy: "The microphone could not be used. Close the apps that may be using it and try again.",
      failed: "Recording could not start. Try again.",
    },
  },
} satisfies Record<Lang, unknown>;

type Saved = { target: VoiceTarget; file: Blob; name: string; kept: boolean };
type Phase =
  | { name: "idle"; problem?: MicProblem }
  | { name: "starting" }
  | { name: "recording"; stream: MediaStream; recording: Recording }
  | { name: "saving"; raw: File; length: number; started: Date; progress: number | null }
  | { name: "done"; raw: File; length: number; started: Date; saved: Saved };

const supported = () =>
  typeof MediaRecorder !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";

export default function VoiceRecorder({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const capable = useBrowserValue(supported, true);
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const [mics, setMics] = useState<Mic[]>([]);
  const [mic, setMic] = useState("");
  const [allowed, setAllowed] = useState(false);
  const [scan, setScan] = useState(0);
  const [target, setTarget] = useState<VoiceTarget>("mp3");
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const live = useRef<{ stream: MediaStream; recording: Recording; started: Date } | null>(null);
  const kept = useRef<Blob | null>(null);
  const converting = useRef<AbortController | null>(null);
  const actions = useRef<HTMLDivElement>(null);
  const shown = useRef(phase.name);
  const url = useObjectUrl(phase.name === "done" ? phase.saved.file : null);

  useEffect(() => {
    if (!capable) return;
    async function list() {
      const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      const choices = micChoices(devices, t.fallbackMic);
      setAllowed(devices.some((device) => device.kind === "audioinput" && device.label !== ""));
      setMics(choices);
      setMic((current) => (choices.some((choice) => choice.id === current) ? current : defaultMic(devices, choices)));
    }
    void list();
    navigator.mediaDevices.addEventListener("devicechange", list);
    return () => navigator.mediaDevices.removeEventListener("devicechange", list);
  }, [capable, t.fallbackMic, scan]);

  useEffect(() => {
    return () => {
      converting.current?.abort();
      releaseMedia(kept.current);
      if (live.current) {
        void live.current.recording.stop();
        stopStream(live.current.stream);
      }
    };
  }, []);

  useEffect(() => {
    if (phase.name !== "recording") return;
    const timer = window.setInterval(() => setElapsed(phase.recording.elapsed()), 200);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (shown.current === phase.name) return;
    shown.current = phase.name;
    if (document.activeElement !== document.body) return;
    actions.current?.querySelector<HTMLElement>("button:enabled")?.focus();
  }, [phase.name]);

  async function save(raw: File, length: number, started: Date, chosen: VoiceTarget) {
    converting.current?.abort();
    const controller = new AbortController();
    converting.current = controller;
    setPhase({ name: "saving", raw, length, started, progress: null });
    let saved: Saved;
    try {
      const converted = await convertMedia(raw, voiceRecipe(chosen, raw.type), {
        signal: controller.signal,
        onProgress: (progress) => {
          if (!controller.signal.aborted) setPhase({ name: "saving", raw, length, started, progress });
        },
      });
      if (controller.signal.aborted) {
        releaseMedia(converted.file);
        return;
      }
      saved = { target: chosen, file: converted.file, name: recordingName(t.prefix, started, chosen), kept: false };
    } catch (error) {
      if (controller.signal.aborted || isAbortError(error)) return;
      saved = { target: chosen, file: raw, name: recordingName(t.prefix, started, extensionOfType(raw.type, false)), kept: true };
    }
    releaseMedia(kept.current);
    kept.current = saved.file;
    setPhase({ name: "done", raw, length, started, saved });
  }

  async function start() {
    setPhase({ name: "starting" });
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: mic ? { deviceId: { exact: mic } } : true });
    } catch (error) {
      setPhase({ name: "idle", problem: micProblem(error) });
      return;
    }
    let recording: Recording;
    try {
      const mimeType = pickType(voiceTypes, (type) => MediaRecorder.isTypeSupported(type));
      recording = new Recording(stream, mimeType ? { mimeType, audioBitsPerSecond: 128_000 } : { audioBitsPerSecond: 128_000 });
    } catch {
      stopStream(stream);
      setPhase({ name: "idle", problem: "failed" });
      return;
    }
    releaseMedia(kept.current);
    kept.current = null;
    live.current = { stream, recording, started: new Date() };
    setScan((count) => count + 1);
    stream.getAudioTracks()[0]?.addEventListener("ended", () => void stop());
    setPaused(false);
    setElapsed(0);
    setPhase({ name: "recording", stream, recording });
  }

  function togglePause() {
    const current = live.current;
    if (!current) return;
    if (current.recording.paused) current.recording.resume();
    else current.recording.pause();
    setPaused(current.recording.paused);
    setElapsed(current.recording.elapsed());
  }

  async function stop() {
    const current = live.current;
    if (!current) return;
    live.current = null;
    const length = current.recording.elapsed();
    const blob = await current.recording.stop();
    stopStream(current.stream);
    const raw = new File([blob], `${t.prefix}.${extensionOfType(blob.type, false)}`, { type: blob.type });
    await save(raw, length, current.started, target);
  }

  function again() {
    converting.current?.abort();
    releaseMedia(kept.current);
    kept.current = null;
    setPhase({ name: "idle" });
  }

  function choose(next: VoiceTarget) {
    setTarget(next);
    if (phase.name === "saving" || (phase.name === "done" && phase.saved.target !== next)) {
      void save(phase.raw, phase.length, phase.started, next);
    }
  }

  if (!capable) {
    return (
      <p role="alert" className="max-w-xl py-6 text-pretty">
        {t.problems.unsupported}
      </p>
    );
  }

  if (phase.name === "recording") {
    return (
      <div className="grid gap-5">
        <p className="flex items-baseline gap-3">
          <span className="text-4xl font-medium tabular-nums">{formatTime(elapsed, locale)}</span>
          <span className="text-muted-foreground">{paused ? t.paused : t.recording}</span>
        </p>
        <LevelMeter stream={phase.stream} paused={paused} />
        <div ref={actions} className="flex flex-wrap gap-3">
          <Button size="lg" onClick={() => void stop()}>
            <SquareIcon />
            {t.stop}
          </Button>
          <Button size="lg" variant="outline" onClick={togglePause}>
            {paused ? <PlayIcon /> : <PauseIcon />}
            {paused ? t.resume : t.pause}
          </Button>
        </div>
      </div>
    );
  }

  if (phase.name === "saving" || phase.name === "done") {
    const saved = phase.name === "done" ? phase.saved : null;
    return (
      <div className="grid gap-6">
        {saved && url && <audio controls src={url} aria-label={t.preview} className="w-full" />}
        <div className="grid gap-2">
          <span id={`${id}-format`} className="text-sm font-medium">
            {t.format}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-format`}
            value={target}
            onValueChange={choose}
            options={voiceTargets.map((value) => ({ value, label: extensionLabel(value) }))}
          />
        </div>
        <div ref={actions} className="grid gap-4">
          {saved ? (
            <>
              <FileList>
                <FileRow
                  icon={<FileMusicIcon />}
                  name={saved.name}
                  meta={`${formatTime(phase.length, locale)} · ${formatBytes(saved.file.size, locale)}`}
                >
                  <Button onClick={() => saveBlob(saved.file, saved.name)}>
                    <DownloadIcon />
                    {t.download}
                  </Button>
                </FileRow>
              </FileList>
              {saved.kept && (
                <p className="text-sm text-pretty text-muted-foreground">
                  {t.kept(extensionLabel(saved.target), extensionLabel(extensionOfType(saved.file.type, false)))}
                </p>
              )}
              <ContinueWith files={() => [keepMedia(saved.file, saved.name)]} />
            </>
          ) : (
            <JobProgress lang={lang} label={t.saving} value={phase.name === "saving" ? phase.progress : null} />
          )}
        </div>
        {saved && (
          <div>
            <Button variant="outline" onClick={again}>
              <MicIcon />
              {t.again}
            </Button>
          </div>
        )}
      </div>
    );
  }

  const problem = phase.name === "idle" ? phase.problem : undefined;
  return (
    <div className="grid gap-5">
      {mics.length > 1 && (
        <div className="grid w-full gap-2 sm:w-80">
          <Label htmlFor={`${id}-mic`}>{t.microphone}</Label>
          <Select
            items={mics.map((choice) => ({ value: choice.id, label: choice.label }))}
            value={mic}
            onValueChange={(value: string | null) => value && setMic(value)}
          >
            <SelectTrigger id={`${id}-mic`} className="w-full [contain:inline-size]">
              <SelectValue className="min-w-0 truncate" />
            </SelectTrigger>
            <SelectContent>
              {mics.map((choice) => (
                <SelectItem key={choice.id} value={choice.id} label={choice.label}>
                  {choice.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      <div ref={actions} className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Button size="lg" disabled={phase.name === "starting"} onClick={() => void start()}>
          <MicIcon />
          {t.record}
        </Button>
        {(problem || !allowed) && (
          <p
            role={problem ? "alert" : undefined}
            className={cn("max-w-xl text-sm text-pretty", problem ? "text-destructive" : "text-muted-foreground")}
          >
            {problem ? t.problems[problem] : t.ask}
          </p>
        )}
      </div>
    </div>
  );
}
