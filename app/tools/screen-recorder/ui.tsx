import { DownloadIcon, FileVideoCameraIcon, MonitorIcon, PauseIcon, PlayIcon, SquareIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileList, FileRow } from "~/components/file-list";
import { JobProgress } from "~/components/job-progress";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { convertMedia, inspectMedia, isAbortError, keepMedia, releaseMedia } from "~/lib/media/client";
import { enabledButton, useRefocus } from "~/lib/media/job";
import { extensionOfType, pickType, Recording, recordingName, stopStream } from "~/lib/media/recording";
import { extensionLabel } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import { captureSupport, type DisplayProblem, displayProblem, screenBitrate, screenRecipe, screenTypes } from "./logic";

type Live = { recording: Recording; streams: MediaStream[]; mixer: AudioContext | null; started: Date };
type Saved = { file: Blob; name: string; kept: boolean };
type Phase =
  | { name: "idle"; problem?: Exclude<DisplayProblem, "cancelled"> }
  | { name: "starting" }
  | { name: "recording"; recording: Recording; noMic: boolean }
  | { name: "saving"; length: number; progress: number | null }
  | { name: "done"; length: number; saved: Saved };

const capture: DisplayMediaStreamOptions & { systemAudio: string; surfaceSwitching: string } = {
  video: { width: { max: 1920 }, height: { max: 1920 }, frameRate: { max: 30 } },
  audio: true,
  systemAudio: "include",
  surfaceSwitching: "include",
};

const support = () =>
  captureSupport({
    display: typeof navigator.mediaDevices?.getDisplayMedia === "function",
    recorder: typeof MediaRecorder !== "undefined",
    touch: matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches,
  });

function soundOf(streams: MediaStream[]) {
  const sources = streams.filter((stream) => stream.getAudioTracks().length > 0);
  if (sources.length < 2) return { track: sources[0]?.getAudioTracks()[0], mixer: null };
  const mixer = new AudioContext();
  const destination = mixer.createMediaStreamDestination();
  for (const stream of sources) mixer.createMediaStreamSource(stream).connect(destination);
  return { track: destination.stream.getAudioTracks()[0], mixer };
}

export default function ScreenRecorder({ lang }: { lang: Lang }) {
  const t = useMessages().tools["screen-recorder"].ui;
  const locale = useNumberLocale(lang);
  const supported = useBrowserValue(support, "ok");
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const [withMic, setWithMic] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const live = useRef<Live | null>(null);
  const kept = useRef<Blob | null>(null);
  const converting = useRef<AbortController | null>(null);
  const actions = useRef<HTMLDivElement>(null);
  const url = useObjectUrl(phase.name === "done" ? phase.saved.file : null);
  useRefocus(phase.name, () => enabledButton(actions));

  useEffect(() => {
    return () => {
      converting.current?.abort();
      releaseMedia(kept.current);
      const current = live.current;
      if (!current) return;
      void current.recording.stop();
      current.streams.forEach(stopStream);
      void current.mixer?.close();
    };
  }, []);

  useEffect(() => {
    if (phase.name !== "recording") return;
    const timer = window.setInterval(() => setElapsed(phase.recording.elapsed()), 200);
    return () => window.clearInterval(timer);
  }, [phase]);

  async function start() {
    setPhase({ name: "starting" });
    let display: MediaStream;
    try {
      display = await navigator.mediaDevices.getDisplayMedia(capture);
    } catch (error) {
      const problem = displayProblem(error);
      setPhase(problem === "cancelled" ? { name: "idle" } : { name: "idle", problem });
      return;
    }
    const streams = [display];
    let noMic = false;
    if (withMic) {
      try {
        streams.push(await navigator.mediaDevices.getUserMedia({ audio: true }));
      } catch {
        noMic = true;
      }
    }
    const [video] = display.getVideoTracks();
    const { track, mixer } = soundOf(streams);
    let recording: Recording;
    try {
      const { width = 1920, height = 1080, frameRate = 30 } = video.getSettings();
      const mimeType = pickType(screenTypes, (type) => MediaRecorder.isTypeSupported(type));
      const options = { videoBitsPerSecond: screenBitrate(width, height, frameRate), audioBitsPerSecond: 128_000 };
      recording = new Recording(new MediaStream(track ? [video, track] : [video]), mimeType ? { ...options, mimeType } : options);
    } catch {
      streams.forEach(stopStream);
      void mixer?.close();
      setPhase({ name: "idle", problem: "failed" });
      return;
    }
    releaseMedia(kept.current);
    kept.current = null;
    live.current = { recording, streams, mixer, started: new Date() };
    video.addEventListener("ended", () => void stop());
    setPaused(false);
    setElapsed(0);
    setPhase({ name: "recording", recording, noMic });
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
    setPhase({ name: "saving", length, progress: null });
    const blob = await current.recording.stop();
    current.streams.forEach(stopStream);
    void current.mixer?.close();
    const extension = extensionOfType(blob.type, true);
    const raw = new File([blob], `${t.prefix}.${extension}`, { type: blob.type });
    const controller = new AbortController();
    converting.current = controller;
    let saved: Saved;
    try {
      const info = await inspectMedia(raw, { signal: controller.signal });
      const converted = await convertMedia(raw, screenRecipe(info), {
        signal: controller.signal,
        onProgress: (progress) => {
          if (!controller.signal.aborted) setPhase({ name: "saving", length, progress });
        },
      });
      if (controller.signal.aborted) {
        releaseMedia(converted.file);
        return;
      }
      saved = { file: converted.file, name: recordingName(t.prefix, current.started, "mp4"), kept: false };
    } catch (error) {
      if (controller.signal.aborted || isAbortError(error)) return;
      saved = { file: raw, name: recordingName(t.prefix, current.started, extension), kept: true };
    }
    kept.current = saved.file;
    setPhase({ name: "done", length, saved });
  }

  function again() {
    releaseMedia(kept.current);
    kept.current = null;
    setPhase({ name: "idle" });
  }

  if (supported !== "ok") {
    return (
      <p role="alert" className="max-w-xl py-6 text-pretty">
        {supported === "phone" ? t.phone : t.browser}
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
        {phase.noMic && <p className="text-sm text-pretty text-muted-foreground">{t.noMic}</p>}
      </div>
    );
  }

  if (phase.name === "saving") return <JobProgress label={t.saving} value={phase.progress} />;

  if (phase.name === "done") {
    const { saved } = phase;
    return (
      <div className="grid gap-6">
        {url && (
          <video
            controls
            playsInline
            src={url}
            aria-label={t.preview}
            className="max-h-[min(26rem,60vh)] w-full rounded-xl bg-muted"
          />
        )}
        <div ref={actions} className="grid gap-4">
          <FileList>
            <FileRow
              icon={<FileVideoCameraIcon />}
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
            <p className="text-sm text-pretty text-muted-foreground">{t.kept("MP4", extensionLabel(extensionOfType(saved.file.type, true)))}</p>
          )}
          <ContinueWith files={() => [keepMedia(saved.file, saved.name)]} />
        </div>
        <div>
          <Button variant="outline" onClick={again}>
            <MonitorIcon />
            {t.again}
          </Button>
        </div>
      </div>
    );
  }

  const problem = phase.name === "idle" ? phase.problem : undefined;
  return (
    <div className="grid gap-5">
      <Label className="flex w-fit items-center gap-2 font-normal">
        <Checkbox checked={withMic} onCheckedChange={(checked) => setWithMic(checked === true)} />
        {t.withMic}
      </Label>
      <div ref={actions} className="grid gap-3">
        <div>
          <Button size="lg" disabled={phase.name === "starting"} onClick={() => void start()}>
            <MonitorIcon />
            {t.record}
          </Button>
        </div>
        {problem ? (
          <p role="alert" className="max-w-xl text-sm text-pretty text-destructive">
            {t.problems[problem]}
          </p>
        ) : (
          <p className="max-w-xl text-sm text-pretty text-muted-foreground">{t.hint}</p>
        )}
      </div>
    </div>
  );
}
