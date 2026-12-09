import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { CaptionsIcon, DownloadIcon, FilmIcon, Trash2Icon } from "~/components/icons";
import { JobProgress } from "~/components/job-progress";
import { MainButton } from "~/components/main-button";
import { ModelStatus } from "~/components/model-status";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { isKind } from "~/lib/file-kinds";
import { baseName, formatBytes, withExtension } from "~/lib/files";
import { keyed } from "~/lib/keys";
import { convertMedia, isAbortError, problemOf, releaseMedia } from "~/lib/media/client";
import { useMediaJob } from "~/lib/media/job";
import { mediaProblem } from "~/lib/media/problems";
import type { MediaProblem } from "~/lib/media/types";
import { useModel } from "~/lib/model";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import {
  captions,
  type Choice,
  choices,
  formats,
  joinText,
  languageName,
  nudgeSegmentTime,
  paragraphs,
  removeSegment,
  type Segment,
  shiftSegments,
  shortClock,
  transcriptFile,
  updateSegmentText,
} from "./logic";
import { downloadSize, openTranscriber, readAudio } from "./transcriber";

type Audio = { state: "reading"; progress: number | null } | { state: "ready"; audio: Blob; duration: number } | { state: "problem"; problem: MediaProblem };
type Run = { state: "waiting" | "running" | "stopped" | "done" | "failed"; segments: Segment[]; reached: number; detected?: string };
type Busy = { label: string; value: number | null };
type Burn = { state: "idle" } | { state: "busy"; progress: number | null } | { state: "failed" } | { state: "done"; file: File };

const fresh: Run = { state: "waiting", segments: [], reached: 0 };

function withOffsets(texts: string[]) {
  let offset = 0;
  return texts.map((text) => {
    const start = offset;
    offset += text.length + 2;
    return { offset: start, text };
  });
}

export default function AudioTranscribe({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const t = messages.tools["audio-transcribe"].ui;
  const progressText = messages.components.modelStatus;
  const locale = useNumberLocale(lang);
  const [file, setFile] = useState<File>();
  const [burn, setBurn] = useState<Burn>({ state: "idle" });
  const burning = useMediaJob();
  const [audio, setAudio] = useState<Audio>({ state: "reading", progress: 0 });
  const [chosen, setChoice] = useState<Choice>();
  const [run, setRun] = useState<Run>(fresh);
  const [view, setView] = useState<"text" | "subtitles">("text");
  const reading = useMediaJob();
  const job = useRef<{ ticket: number; stop: () => void } | undefined>(undefined);
  const tickets = useRef(0);
  const transcriber = useModel({ open: openTranscriber, size: downloadSize, needed: file !== undefined });
  const { model } = transcriber;
  const choice = chosen ?? lang;
  const begin = useEffectEvent((source: Blob) => start(source, run, choice));

  useEffect(() => {
    if (model.state === "ready" && audio.state === "ready" && run.state === "waiting") begin(audio.audio);
  }, [model.state, audio, run.state]);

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

  async function read(next: File, signal: AbortSignal) {
    try {
      const result = await readAudio(next, {
        signal,
        onProgress: (progress) => {
          if (!signal.aborted) setAudio({ state: "reading", progress });
        },
      });
      if (signal.aborted) {
        releaseMedia(result.audio);
        return;
      }
      reading.keep(result.audio);
      setAudio({ state: "ready", ...result });
    } catch (error) {
      if (signal.aborted || isAbortError(error)) return;
      setAudio({ state: "problem", problem: problemOf(error) });
    }
  }

  function clear() {
    halt();
    reading.cancel();
    reading.keep(null);
    burning.cancel();
    burning.keep(null);
    setBurn({ state: "idle" });
    setRun(fresh);
  }

  async function burnSubtitles(source: File, segments: Segment[]) {
    const cues = captions(segments);
    if (cues.length === 0) return;
    setBurn({ state: "busy", progress: null });
    const signal = burning.start();
    try {
      const converted = await convertMedia(
        source,
        {
          container: "mp4",
          video: { codec: "avc", quality: "high", subtitles: cues },
          audio: {},
        },
        {
          signal,
          onProgress: (value) => {
            if (!signal.aborted) setBurn({ state: "busy", progress: value || null });
          },
        },
      );
      if (signal.aborted) {
        releaseMedia(converted.file);
        return;
      }
      burning.keep(converted.file);
      const name = `${baseName(source.name)}-${t.burnSuffix}.mp4`;
      const output = new File([converted.file], name, { type: "video/mp4" });
      saveBlob(output, name);
      setBurn({ state: "done", file: output });
    } catch (error) {
      if (!signal.aborted && !isAbortError(error)) setBurn({ state: "failed" });
    }
  }

  function cancelBurn() {
    burning.cancel();
    setBurn({ state: "idle" });
  }

  function choose(files: File[]) {
    const next = files[0];
    if (!next) return;
    clear();
    setFile(next);
    setAudio({ state: "reading", progress: 0 });
    void read(next, reading.start());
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

  function editCue(index: number, text: string) {
    setRun((previous) => ({ ...previous, segments: updateSegmentText(previous.segments, index, text) }));
  }

  function nudgeCue(index: number, edge: "start" | "end", delta: number) {
    setRun((previous) => ({ ...previous, segments: nudgeSegmentTime(previous.segments, index, edge, delta) }));
  }

  function shiftAll(delta: number) {
    setRun((previous) => ({ ...previous, segments: shiftSegments(previous.segments, delta) }));
  }

  function deleteCue(index: number) {
    setRun((previous) => ({ ...previous, segments: removeSegment(previous.segments, index) }));
  }

  if (!file) {
    return (
      <WorkspaceEmpty className="gap-3">
        <FileDrop lang={lang} kind="media" onFiles={choose} />
        <ModelStatus lang={lang} model={model} size={transcriber.size} onRetry={transcriber.retry} />
      </WorkspaceEmpty>
    );
  }

  const video = isKind(file, "video");
  const duration = audio.state === "ready" ? audio.duration : null;
  const meta = [
    duration === null ? null : formatTime(duration, locale),
    choice === "auto" && run.detected ? t.detected(languageName(run.detected, lang)) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const total = duration ?? 0;
  const transcribing = t.transcribing(formatTime(Math.min(run.reached, total), locale), formatTime(total, locale));
  const reached = total > 0 && run.reached > 0 ? Math.min(1, run.reached / total) : null;
  const modelValue = model.state === "downloading" && model.total > 0 ? model.loaded / model.total : null;

  function busy(): Busy | null {
    if (audio.state === "problem" || model.state === "failed") return null;
    if (model.state === "downloading") return { label: progressText.downloading, value: modelValue };
    if (model.state !== "ready") return { label: progressText.preparing, value: null };
    if (audio.state === "reading") return { label: t.reading, value: audio.progress || null };
    if (run.state === "waiting" || run.state === "running") return { label: transcribing, value: reached };
    return null;
  }

  function waiting() {
    if (model.state === "failed") {
      return (
        <div className="m-auto p-6">
          <ModelStatus lang={lang} model={model} size={transcriber.size} onRetry={transcriber.retry} />
        </div>
      );
    }
    if (model.state === "downloading") {
      const { loaded, total: bytes } = model;
      return (
        <Working
          className="flex-1"
          title={progressText.downloading}
          detail={bytes > 0 ? progressText.downloaded(formatNumber(loaded / 1048576, locale, 1), formatBytes(bytes, locale)) : undefined}
          value={modelValue}
          onCancel={cancel}
        />
      );
    }
    if (model.state !== "ready") return <Working className="flex-1" title={progressText.preparing} onCancel={cancel} />;
    if (audio.state === "reading") return <Working className="flex-1" title={t.reading} value={audio.progress || null} onCancel={cancel} />;
    if (run.state === "waiting" || run.state === "running") return <Working className="flex-1" title={transcribing} value={reached} onCancel={stop} />;
    return <div className="m-auto grid justify-items-center gap-3 p-6 text-center">{outcome()}</div>;
  }

  function outcome() {
    if (run.state === "failed") {
      return (
        <div role="alert" className="contents">
          <p className="text-sm text-destructive">{t.failed}</p>
          <Button variant="outline" onClick={resume}>
            {messages.app.retry}
          </Button>
        </div>
      );
    }
    if (run.state === "stopped") {
      return (
        <>
          <p className="text-sm text-muted-foreground tabular-nums">{t.stopped(formatTime(run.reached, locale))}</p>
          <Button variant="outline" onClick={resume}>
            {t.resume}
          </Button>
        </>
      );
    }
    if (run.state === "done" && run.segments.length === 0) return <p className="text-sm text-muted-foreground">{t.silent}</p>;
    return null;
  }

  function footer() {
    if (burn.state === "busy") return <JobProgress label={t.burning} value={burn.progress} onCancel={cancelBurn} />;
    if (run.state === "waiting" || run.state === "running") return <JobProgress label={transcribing} value={reached} onCancel={stop} />;
    const result = outcome();
    return result ? <div className="flex flex-wrap items-center gap-x-4 gap-y-3">{result}</div> : null;
  }

  const working = busy();
  const ending = run.segments.length > 0 ? footer() : null;

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar title={file.name} meta={meta || undefined}>
          <FileDrop lang={lang} kind="media" compact onFiles={choose} />
        </CanvasBar>
        {audio.state === "problem" ? (
          <CanvasProblem icon={<CaptionsIcon />}>
            {mediaProblem(messages.mediaProblems, audio.problem, video ? "video" : "audio")}
          </CanvasProblem>
        ) : (
          <section
            aria-label={t.transcript}
            className="flex min-h-80 flex-1 flex-col overflow-hidden rounded-xl bg-card shadow-raise ring-1 ring-border @2xl/main:h-(--stage-h) @2xl/main:flex-none"
          >
            {run.segments.length === 0 ? (
              waiting()
            ) : (
              <>
                <div className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
                  <SegmentedControl
                    aria-label={t.transcript}
                    value={view}
                    onValueChange={setView}
                    options={[
                      { value: "text", label: t.views.text },
                      { value: "subtitles", label: t.views.subtitles },
                    ]}
                  />
                  {view === "subtitles" && (
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span>{t.shiftLabel}</span>
                      <Button variant="outline" size="sm" onClick={() => shiftAll(-0.2)}>
                        {t.shiftBack}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => shiftAll(0.2)}>
                        {t.shiftForward}
                      </Button>
                    </div>
                  )}
                </div>

                {view === "text" ? (
                  <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-4 text-[15px] leading-relaxed text-pretty sm:p-6">
                    {withOffsets(paragraphs(run.segments)).map((paragraph) => (
                      <p key={paragraph.offset}>{paragraph.text}</p>
                    ))}
                  </div>
                ) : (
                  <div className="grid max-h-[min(60dvh,34rem)] min-h-0 flex-1 content-start gap-2 overflow-y-auto p-4 @2xl/main:max-h-none">
                    {keyed(run.segments, (segment) => `${segment.start}-${segment.end}`).map(({ key, item: segment }, index) => (
                      <div key={key} className="grid gap-1.5 rounded-lg border bg-background p-2.5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
                        <div className="flex items-center gap-1 font-mono text-xs text-muted-foreground tabular-nums">
                          <button
                            type="button"
                            aria-label={`${t.shiftBack} (${index + 1})`}
                            onClick={() => nudgeCue(index, "start", -0.2)}
                            className="rounded px-1 py-0.5 hover:bg-muted"
                          >
                            −
                          </button>
                          <span>{shortClock(segment.start)}</span>
                          <span aria-hidden>→</span>
                          <span>{shortClock(segment.end)}</span>
                          <button
                            type="button"
                            aria-label={`${t.shiftForward} (${index + 1})`}
                            onClick={() => nudgeCue(index, "end", 0.2)}
                            className="rounded px-1 py-0.5 hover:bg-muted"
                          >
                            +
                          </button>
                        </div>
                        <Input
                          aria-label={t.cueText(index + 1)}
                          value={segment.text}
                          onChange={(event) => editCue(index, event.target.value)}
                          className="h-8 text-sm"
                        />
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t.removeCue}
                          title={t.removeCue}
                          onClick={() => deleteCue(index)}
                          className="justify-self-end hover:text-destructive"
                        >
                          <Trash2Icon className="size-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
                {ending && <div className="shrink-0 border-t px-4 py-3">{ending}</div>}
              </>
            )}
          </section>
        )}
      </Canvas>
      <TranscriptPanel
        key={`${file.name}-${file.size}-${file.lastModified}`}
        file={file}
        run={run}
        choice={choice}
        working={working}
        burn={burn}
        onLanguage={changeLanguage}
        onBurn={() => void burnSubtitles(file, run.segments)}
      />
      <p aria-live="polite" className="sr-only">
        {run.state === "done" ? (run.segments.length > 0 ? t.finished : t.silent) : ""}
      </p>
    </Workspace>
  );
}

function TranscriptPanel({
  file,
  run,
  choice,
  working,
  burn,
  onLanguage,
  onBurn,
}: {
  file: File;
  run: Run;
  choice: Choice;
  working: Busy | null;
  burn: Burn;
  onLanguage: (choice: Choice) => void;
  onBurn: () => void;
}) {
  const messages = useMessages();
  const t = messages.tools["audio-transcribe"].ui;
  const id = useId();
  const text = joinText(run.segments);
  const finished = run.state === "done" || run.state === "stopped";

  return (
    <Panel aria-label={messages.tools["audio-transcribe"].name}>
      <PanelGroup label={t.language} labelId={`${id}-language`}>
        <Select
          items={choices.map((value) => ({ value, label: t.choices[value] }))}
          value={choice}
          onValueChange={(next) => next && onLanguage(next)}
        >
          <SelectTrigger id={`${id}-language`} className="w-full">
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
      </PanelGroup>
      <PanelResult>
        {finished && run.segments.length > 0 ? (
          <>
            <CopyButton value={text} />
            <div className="grid grid-cols-3 gap-2">
              {formats.map((format) => (
                <Button
                  key={format}
                  variant="outline"
                  size="sm"
                  aria-label={t.download(format.toUpperCase())}
                  onClick={() => saveBlob(transcriptFile(run.segments, format), withExtension(file.name, format))}
                >
                  <DownloadIcon />
                  {format.toUpperCase()}
                </Button>
              ))}
            </div>
            {isKind(file, "video") && (
              <div className="grid gap-2 border-t pt-2.5">
                {burn.state === "busy" ? (
                  <WorkingButton className="h-8" label={t.burning} value={burn.progress} />
                ) : (
                  <MainButton size="sm" className="w-full" onClick={onBurn}>
                    <FilmIcon />
                    {t.burnVideo}
                  </MainButton>
                )}
                {burn.state === "failed" && (
                  <p role="alert" className="text-xs text-pretty text-destructive">
                    {t.burnFailed}
                  </p>
                )}
                {burn.state === "done" && <ContinueWith className="w-full justify-center" files={() => [burn.file]} />}
              </div>
            )}
            <p className="text-xs text-muted-foreground">{t.subtitles}</p>
          </>
        ) : (
          <>
            {working && <WorkingButton label={working.label} value={working.value} />}
            <p className="text-xs text-muted-foreground">{t.subtitles}</p>
          </>
        )}
      </PanelResult>
    </Panel>
  );
}
