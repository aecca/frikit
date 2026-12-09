import { useState } from "react";
import { ClipEditor } from "~/components/clip-editor";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, ScissorsIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { OpeningVideo } from "~/components/opening-video";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes, outputName } from "~/lib/files";
import { convertMedia, isAbortError, keepMedia, problemOf, releaseMedia } from "~/lib/media/client";
import { useMediaJob } from "~/lib/media/job";
import { mediaProblem } from "~/lib/media/problems";
import { useVideoSource } from "~/lib/media/source";
import type { Span } from "~/lib/media/timeline";
import { containers, type MediaProblem, type VideoMedia } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import { useSlow } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import { trimRecipe } from "./logic";

type Source = { id: string; file: File };
type Result = { key: string; file: Blob; name: string; span: Span; audioDropped: boolean };
type Job = { state: "idle" } | { state: "working"; progress: number | null } | { state: "failed"; problem: MediaProblem };

export default function VideoTrim({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<Source | null>(null);

  function open(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  if (!source) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="video" onFiles={open} />
      </WorkspaceEmpty>
    );
  }
  return <Trimmer key={source.id} lang={lang} file={source.file} onFiles={open} />;
}

function Trimmer({ lang, file, onFiles }: { lang: Lang; file: File; onFiles: (files: File[]) => void }) {
  const state = useVideoSource(file);

  if (state.status !== "ready") {
    return <OpeningVideo lang={lang} file={file} problem={state.status === "problem" ? state.problem : undefined} onFiles={onFiles} />;
  }
  return <TrimEditor lang={lang} file={file} info={state.info} onFiles={onFiles} />;
}

function TrimEditor({ lang, file, info, onFiles }: { lang: Lang; file: File; info: VideoMedia; onFiles: (files: File[]) => void }) {
  const messages = useMessages();
  const texts = messages.tools["video-trim"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const [span, setSpan] = useState<Span>([0, info.duration]);
  const [withAudio, setWithAudio] = useState(true);
  const [job, setJob] = useState<Job>({ state: "idle" });
  const [result, setResult] = useState<Result>();
  const media = useMediaJob();
  const key = `${span[0]}:${span[1]}:${withAudio}`;
  const fresh = result?.key === key;
  const slow = useSlow(job.state === "working");
  const progress = job.state === "working" ? job.progress || null : null;

  async function cut() {
    const signal = media.start();
    const recipe = trimRecipe(info, span, withAudio);
    const name = outputName(file.name, containers[recipe.container].extension, t.suffix);
    setJob({ state: "working", progress: 0 });
    try {
      const converted = await convertMedia(file, recipe, {
        signal,
        onProgress: (progress) => {
          if (!signal.aborted) setJob({ state: "working", progress });
        },
      });
      if (signal.aborted) {
        releaseMedia(converted.file);
        return;
      }
      media.keep(converted.file);
      setResult({ key, name, span, file: converted.file, audioDropped: converted.audioDropped });
      setJob({ state: "idle" });
    } catch (error) {
      if (signal.aborted || isAbortError(error)) return;
      setJob({ state: "failed", problem: problemOf(error) });
    }
  }

  function cancel() {
    media.cancel();
    setJob({ state: "idle" });
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar
          title={file.name}
          meta={`${formatTime(info.duration, locale)} · ${info.video.width} × ${info.video.height} · ${formatBytes(file.size, locale)}`}
        >
          <FileDrop lang={lang} kind="video" compact onFiles={onFiles} />
        </CanvasBar>
        <div className="relative">
          <div inert={slow} className="isolate">
            <ClipEditor lang={lang} file={file} info={info} span={span} onSpanChange={setSpan} />
          </div>
          {slow && (
            <div className="absolute inset-0 z-10 flex flex-col rounded-xl bg-card shadow-raise ring-1 ring-border">
              <Working className="flex-1" title={t.working} value={progress} onCancel={cancel} />
            </div>
          )}
        </div>
      </Canvas>
      <Panel aria-label={texts.name}>
        <MemoryWarning neededMb={Math.max(100, Math.round((file.size / 1048576) * 2.5))} />
        <PanelGroup label={t.part(formatTime(span[0], locale, 1), formatTime(span[1], locale, 1))}>
          {info.audio && (
            <Label className="flex w-fit items-center gap-2 font-normal">
              <Checkbox checked={!withAudio} onCheckedChange={(checked) => setWithAudio(checked !== true)} />
              {t.withoutAudio}
            </Label>
          )}
        </PanelGroup>
        <PanelResult>
          {job.state === "working" ? (
            <WorkingButton label={t.working} value={progress} />
          ) : fresh ? (
            <Button size="lg" className="w-full" variant="outline" disabled>
              <ScissorsIcon />
              {t.cut}
            </Button>
          ) : (
            <MainButton size="lg" className="w-full" onClick={cut}>
              <ScissorsIcon />
              {t.cut}
            </MainButton>
          )}
          {job.state === "failed" && (
            <p role="alert" className="text-sm text-destructive">
              {mediaProblem(messages.mediaProblems, job.problem, "video")}
            </p>
          )}
          {result && (
            <>
              <p className="text-sm text-muted-foreground tabular-nums">
                {t.part(formatTime(result.span[0], locale, 1), formatTime(result.span[1], locale, 1))} · {formatBytes(result.file.size, locale)}
              </p>
              {result.audioDropped && <p className="text-xs text-muted-foreground">{messages.mediaProblems.audioDropped}</p>}
              {fresh ? (
                <MainButton size="lg" className="w-full" onClick={() => saveBlob(result.file, result.name)}>
                  <DownloadIcon />
                  {t.download}
                </MainButton>
              ) : (
                <Button size="lg" className="w-full" variant="outline" onClick={() => saveBlob(result.file, result.name)}>
                  <DownloadIcon />
                  {t.download}
                </Button>
              )}
              <ContinueWith className="w-full justify-center" files={() => [keepMedia(result.file, result.name)]} />
            </>
          )}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
