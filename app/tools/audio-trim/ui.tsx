import { type RefObject, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, FileMusicIcon, ScissorsIcon, StopFillIcon, PlayFillIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { TimeField } from "~/components/time-range";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Tip } from "~/components/ui/tooltip";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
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
import { enabledButton, useMediaJob, useRefocus } from "~/lib/media/job";
import { mediaProblem } from "~/lib/media/problems";
import { useAudioSource } from "~/lib/media/source";
import { limitSpan, type Span } from "~/lib/media/timeline";
import type { MediaInfo, MediaProblem } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import { useSlow } from "~/lib/paint";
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

type Source = { id: string; file: File };
type Result = { blob: Blob; name: string; duration: number };
type Job =
  | { status: "idle" }
  | { status: "working"; progress: number | null }
  | { status: "done"; result: Result }
  | { status: "failed"; problem: MediaProblem };

const waveformBuckets = 2000;
const noFades: Fades = { start: false, end: false };
const controls =
  'input:not([type="range"]), textarea, select, button, a, [role="button"], [role="checkbox"], [role="radio"], [role="option"], [role="combobox"], [contenteditable="true"]';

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

  if (!source) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="audio" onFiles={open} />
      </WorkspaceEmpty>
    );
  }
  return <Opened key={source.id} lang={lang} file={source.file} onFiles={open} />;
}

function Opened({ lang, file, onFiles }: { lang: Lang; file: File; onFiles: (files: File[]) => void }) {
  const messages = useMessages();
  const t = messages.tools["audio-trim"].ui;
  const inspection = useAudioSource(file);
  const slow = useSlow(inspection.status === "loading");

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
  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar title={file.name} meta={problem ? undefined : t.reading}>
          <FileDrop lang={lang} kind="audio" compact onFiles={onFiles} />
        </CanvasBar>
        {problem ? (
          <CanvasProblem icon={<FileMusicIcon />}>{mediaProblem(messages.mediaProblems, problem, "audio")}</CanvasProblem>
        ) : (
          <div className="flex min-h-56 flex-1 flex-col @2xl/main:min-h-(--stage-h)">
            {slow && <Working className="flex-1" title={t.reading} />}
          </div>
        )}
      </Canvas>
    </Workspace>
  );
}

function useWaveform(file: File, enabled: boolean) {
  const [peaks, setPeaks] = useState<Float32Array | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    readWaveform(file, waveformBuckets, { signal: controller.signal, onPeaks: (next) => setPeaks(next) }).then(
      (next) => {
        if (!controller.signal.aborted) setPeaks(next);
      },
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

function Timing({
  span,
  locale,
  playing,
  playable,
  onChange,
  onToggle,
}: {
  span: Span;
  locale: string;
  playing: boolean;
  playable: boolean;
  onChange: (next: Span, moved: 0 | 1) => void;
  onToggle: () => void;
}) {
  const messages = useMessages();
  const t = messages.tools["audio-trim"].ui;
  return (
    <div className="grid grid-cols-2 items-end gap-x-4 gap-y-3 sm:flex sm:flex-wrap">
      <TimeField label={t.start} value={span[0]} locale={locale} onCommit={(seconds) => onChange([seconds, span[1]], 0)} />
      <TimeField label={t.end} value={span[1]} locale={locale} onCommit={(seconds) => onChange([span[0], seconds], 1)} />
      <p className="self-center text-sm text-muted-foreground tabular-nums sm:self-end sm:pb-2.5">
        {t.length}: {formatTime(span[1] - span[0], locale, 1)}
      </p>
      <Tip label={t.playKey} describes>
        <Button
          variant="outline"
          size="lg"
          disabled={!playable}
          aria-keyshortcuts="Space"
          onClick={onToggle}
          className="w-32 justify-self-end sm:ml-auto"
        >
          {playing ? <StopFillIcon /> : <PlayFillIcon />}
          {playing ? t.stop : t.play}
        </Button>
      </Tip>
    </div>
  );
}

function Format({
  options,
  output,
  onChange,
}: {
  options: { value: Output; label: string }[];
  output: Output;
  onChange: (next: Output) => void;
}) {
  const messages = useMessages();
  const t = messages.tools["audio-trim"].ui;
  const id = useId();
  return (
    <PanelGroup label={t.format} labelId={`${id}-format`}>
      <Select items={options} value={output} onValueChange={(next: Output | null) => next && onChange(next)}>
        <SelectTrigger aria-labelledby={`${id}-format`} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {output === "ringtone" && <p className="text-xs text-muted-foreground">{t.ringtoneNote}</p>}
    </PanelGroup>
  );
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
  const messages = useMessages();
  const t = messages.tools["audio-trim"].ui;
  const locale = useNumberLocale(lang);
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
  const mp3 = useRef<Promise<Mp3Index | null> | null>(null);
  const media = useMediaJob();
  const maxLength = output === "ringtone" ? ringtoneLength : undefined;
  const fade = fadeLength(span);
  const take = { span, fadeIn: fades.start ? fade : 0, fadeOut: fades.end ? fade : 0 };
  const player = usePlayer(file, take, duration, playhead);
  const slow = useSlow(job.status === "working");
  const stage = useRef<HTMLDivElement>(null);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== " " || event.repeat || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (!target || (target !== document.body && !root.current?.contains(target))) return;
    if (target.closest(controls)) return;
    event.preventDefault();
    player.toggle();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  function reset() {
    media.cancel();
    media.keep(null);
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
    media.keep(null);
    player.stop();
    const signal = media.start();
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
          signal,
          onProgress: (progress) => {
            if (!signal.aborted) setJob({ status: "working", progress });
          },
        });
        done = { blob: converted.file, name: outputName(file.name, plan.extension, t.suffix), duration: trim.end - trim.start };
        if (plan.copy && !(await complete(done, signal).catch(() => false))) {
          releaseMedia(done.blob);
          throw new MediaError("audio-codec");
        }
      }
      if (signal.aborted) {
        releaseMedia(done?.blob);
        return;
      }
      if (!done) {
        setJob({ status: "failed", problem: "failed" });
        return;
      }
      media.keep(done.blob);
      setJob({ status: "done", result: done });
    } catch (error) {
      if (signal.aborted || isAbortError(error)) return;
      setJob({ status: "failed", problem: problemOf(error) });
    }
  }

  if (outputs.length === 0) {
    return (
      <Workspace>
        <Canvas aria-label={file.name}>
          <CanvasBar title={file.name}>
            <FileDrop lang={lang} kind="audio" compact onFiles={onFiles} />
          </CanvasBar>
          <CanvasProblem icon={<FileMusicIcon />}>{mediaProblem(messages.mediaProblems, "audio-codec", "audio")}</CanvasProblem>
        </Canvas>
      </Workspace>
    );
  }

  const options = outputs.map((value) => ({
    value,
    label: value === "same" ? sameLabel(info, file.name) : value === "ringtone" ? t.ringtone : value.toUpperCase(),
  }));

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar
          title={file.name}
          meta={`${formatTime(duration, locale)} · ${formatBytes(file.size, locale)} · ${sourceLabel(info, file.name)}`}
        >
          <FileDrop lang={lang} kind="audio" compact onFiles={onFiles} />
        </CanvasBar>
        {slow ? (
          <div ref={stage} className="flex min-h-80 flex-1 flex-col overflow-hidden rounded-xl bg-card shadow-raise ring-1 ring-border @2xl/main:min-h-(--stage-h)">
            <Working
              className="flex-1"
              title={t.working}
              value={job.status === "working" ? job.progress || null : null}
              onCancel={reset}
            />
          </div>
        ) : (
          <div ref={root} className="grid flex-1 content-center gap-4 @2xl/main:min-h-(--stage-h)">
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
            <Timing
              span={span}
              locale={locale}
              playing={player.playing}
              playable={player.playable}
              onChange={changeSpan}
              onToggle={player.toggle}
            />
            {(!decodable || !player.playable) && (
              <p className="text-sm text-pretty text-muted-foreground">{decodable ? t.unplayable : t.limited}</p>
            )}
          </div>
        )}
      </Canvas>
      <Panel aria-label={messages.tools["audio-trim"].name}>
        <MemoryWarning neededMb={Math.max(80, Math.round((file.size / 1048576) * 3))} />
        {decodable && (
          <PanelGroup label={t.selection}>
            <div className="grid gap-2.5">
              <Label className="font-normal">
                <Checkbox checked={fades.start} onCheckedChange={(checked) => changeFades({ ...fades, start: checked === true })} />
                {t.fadeIn}
              </Label>
              <Label className="font-normal">
                <Checkbox checked={fades.end} onCheckedChange={(checked) => changeFades({ ...fades, end: checked === true })} />
                {t.fadeOut}
              </Label>
            </div>
          </PanelGroup>
        )}
        {options.length > 1 && <Format options={options} output={output} onChange={changeOutput} />}
        <PanelResult>
          <Action job={job} slow={slow} stage={stage} locale={locale} onCut={cut} onReset={reset} />
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function Action({
  job,
  slow,
  stage,
  locale,
  onCut,
  onReset,
}: {
  job: Job;
  slow: boolean;
  stage: RefObject<HTMLDivElement | null>;
  locale: string;
  onCut: () => void;
  onReset: () => void;
}) {
  const messages = useMessages();
  const t = messages.tools["audio-trim"].ui;
  const area = useRef<HTMLDivElement>(null);
  useRefocus(job.status === "working" && !slow ? "starting" : job.status, () => enabledButton(area) ?? enabledButton(stage));

  return (
    <div ref={area} className="grid gap-2.5">
      {job.status === "working" && slow ? (
        <WorkingButton label={t.working} value={job.progress || null} />
      ) : job.status === "done" ? (
        <div aria-live="polite" className="grid gap-2.5">
          <p className="text-sm text-muted-foreground tabular-nums">
            {job.result.name} · {formatTime(job.result.duration, locale, 1)} · {formatBytes(job.result.blob.size, locale)}
          </p>
          <MainButton size="lg" className="w-full" onClick={() => saveBlob(job.result.blob, job.result.name)}>
            <DownloadIcon />
            {t.download}
          </MainButton>
          <Button size="sm" variant="outline" className="w-full" onClick={onReset}>
            <ScissorsIcon />
            {t.again}
          </Button>
          <ContinueWith className="w-full justify-center" files={() => [keepMedia(job.result.blob, job.result.name)]} />
        </div>
      ) : (
        <>
          <MainButton size="lg" className="w-full" disabled={job.status === "working"} onClick={onCut}>
            <ScissorsIcon />
            {t.cut}
          </MainButton>
          {job.status === "failed" && (
            <p role="alert" className="text-sm text-destructive">
              {mediaProblem(messages.mediaProblems, job.problem, "audio")}
            </p>
          )}
        </>
      )}
    </div>
  );
}
