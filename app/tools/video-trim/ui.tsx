import { DownloadIcon, FilmIcon, ScissorsIcon } from "lucide-react";
import { useState } from "react";
import { ClipEditor } from "~/components/clip-editor";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { JobProgress } from "~/components/job-progress";
import { MemoryWarning } from "~/components/memory-warning";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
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
  const messages = useMessages();
  const locale = useNumberLocale(lang);
  const state = useVideoSource(file);

  if (state.status !== "ready") {
    return (
      <Workspace>
        <Canvas aria-label={file.name}>
          <CanvasBar title={file.name} meta={formatBytes(file.size, locale)}>
            <FileDrop lang={lang} kind="video" compact onFiles={onFiles} />
          </CanvasBar>
          {state.status === "problem" ? (
            <CanvasProblem icon={<FilmIcon />}>{mediaProblem(messages.mediaProblems, state.problem, "video")}</CanvasProblem>
          ) : (
            <div className="grid min-h-56 flex-1 place-items-center text-sm text-muted-foreground">
              {messages.components.clipEditor.reading}
            </div>
          )}
        </Canvas>
      </Workspace>
    );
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
        <ClipEditor lang={lang} file={file} info={info} span={span} onSpanChange={setSpan} />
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
            <JobProgress label={t.working} value={job.progress} onCancel={cancel} />
          ) : (
            <Button size="lg" className="w-full" variant={fresh ? "outline" : "default"} disabled={fresh} onClick={cut}>
              <ScissorsIcon />
              {t.cut}
            </Button>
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
              <Button size="lg" className="w-full" variant={fresh ? "default" : "outline"} onClick={() => saveBlob(result.file, result.name)}>
                <DownloadIcon />
                {t.download}
              </Button>
              <ContinueWith className="w-full justify-center" files={() => [keepMedia(result.file, result.name)]} />
            </>
          )}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
