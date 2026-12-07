import { cn } from "cn";
import { type Ref, useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileList, FileRow } from "~/components/file-list";
import { DownloadIcon, FileMusicIcon, MicIcon } from "~/components/icons";
import { JobProgress } from "~/components/job-progress";
import { MainButton } from "~/components/main-button";
import { RecordingControls } from "~/components/recording-controls";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { convertMedia, isAbortError, keepMedia, releaseMedia } from "~/lib/media/client";
import { enabledButton, useRefocus } from "~/lib/media/job";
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

type Saved = { target: VoiceTarget; file: Blob; name: string; kept: boolean };
type Phase =
  | { name: "idle"; problem?: MicProblem }
  | { name: "starting" }
  | { name: "recording"; stream: MediaStream; recording: Recording }
  | { name: "saving"; raw: File; length: number; started: Date; progress: number | null }
  | { name: "done"; raw: File; length: number; started: Date; saved: Saved };

const supported = () =>
  typeof MediaRecorder !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";

function Result({
  ref,
  id,
  phase,
  url,
  target,
  locale,
  onTarget,
  onAgain,
}: {
  ref: Ref<HTMLDivElement>;
  id: string;
  phase: Extract<Phase, { name: "saving" | "done" }>;
  url: string | null;
  target: VoiceTarget;
  locale: string;
  onTarget: (next: VoiceTarget) => void;
  onAgain: () => void;
}) {
  const t = useMessages().tools["voice-recorder"].ui;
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
          onValueChange={onTarget}
          options={voiceTargets.map((value) => ({ value, label: extensionLabel(value) }))}
        />
      </div>
      <div ref={ref} className="grid gap-4">
        {saved ? (
          <>
            <FileList>
              <FileRow
                icon={<FileMusicIcon />}
                name={saved.name}
                meta={`${formatTime(phase.length, locale)} · ${formatBytes(saved.file.size, locale)}`}
              >
                <MainButton onClick={() => saveBlob(saved.file, saved.name)}>
                  <DownloadIcon />
                  {t.download}
                </MainButton>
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
          <JobProgress label={t.saving} value={phase.name === "saving" ? phase.progress : null} />
        )}
      </div>
      {saved && (
        <div>
          <Button variant="outline" onClick={onAgain}>
            <MicIcon />
            {t.again}
          </Button>
        </div>
      )}
    </div>
  );
}

export default function VoiceRecorder({ lang }: { lang: Lang }) {
  const t = useMessages().tools["voice-recorder"].ui;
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
  const url = useObjectUrl(phase.name === "done" ? phase.saved.file : null);
  useRefocus(phase.name, () => enabledButton(actions));

  useEffect(() => {
    if (!capable) return;
    let active = true;
    async function list() {
      const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      if (!active) return;
      const choices = micChoices(devices, t.fallbackMic);
      setAllowed(devices.some((device) => device.kind === "audioinput" && device.label !== ""));
      setMics(choices);
      setMic((current) => (choices.some((choice) => choice.id === current) ? current : defaultMic(devices, choices)));
    }
    void list();
    navigator.mediaDevices.addEventListener("devicechange", list);
    return () => {
      active = false;
      navigator.mediaDevices.removeEventListener("devicechange", list);
    };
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
        <RecordingControls ref={actions} paused={paused} labels={t} onStop={() => void stop()} onToggle={togglePause} />
      </div>
    );
  }

  if (phase.name === "saving" || phase.name === "done") {
    return (
      <Result
        ref={actions}
        id={id}
        phase={phase}
        url={url}
        target={target}
        locale={locale}
        onTarget={choose}
        onAgain={again}
      />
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
        <MainButton size="lg" disabled={phase.name === "starting"} onClick={() => void start()}>
          <MicIcon />
          {t.record}
        </MainButton>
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
