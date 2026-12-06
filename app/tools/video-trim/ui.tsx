import { DownloadIcon, FileVideoCameraIcon, ScissorsIcon } from "lucide-react";
import { useState } from "react";
import { ClipEditor, ClipHeader } from "~/components/clip-editor";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { JobProgress } from "~/components/job-progress";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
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

  if (!source) return <FileDrop lang={lang} kind="video" onFiles={open} />;
  return <Trimmer key={source.id} lang={lang} file={source.file} onFiles={open} />;
}

function Trimmer({ lang, file, onFiles }: { lang: Lang; file: File; onFiles: (files: File[]) => void }) {
  const state = useVideoSource(file);
  return (
    <div className="grid gap-6">
      <ClipHeader lang={lang} file={file} state={state} onFiles={onFiles} />
      {state.status === "ready" && <TrimEditor lang={lang} file={file} info={state.info} />}
    </div>
  );
}

function TrimEditor({ lang, file, info }: { lang: Lang; file: File; info: VideoMedia }) {
  const messages = useMessages();
  const t = messages.tools["video-trim"].ui;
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
    <div className="grid gap-6">
      <ClipEditor lang={lang} file={file} info={info} span={span} onSpanChange={setSpan} />
      {info.audio && (
        <Label className="flex w-fit items-center gap-2 font-normal">
          <Checkbox checked={!withAudio} onCheckedChange={(checked) => setWithAudio(checked !== true)} />
          {t.withoutAudio}
        </Label>
      )}
      <div className="grid gap-4">
        {job.state === "working" ? (
          <JobProgress label={t.working} value={job.progress} onCancel={cancel} />
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button size="lg" variant={fresh ? "outline" : "default"} disabled={fresh} onClick={cut}>
              <ScissorsIcon />
              {t.cut}
            </Button>
            {job.state === "failed" && (
              <p role="alert" className="text-sm text-destructive">
                {mediaProblem(messages.mediaProblems, job.problem, "video")}
              </p>
            )}
          </div>
        )}
        {result && (
          <div className="grid gap-1">
            <FileList>
              <FileRow
                icon={<FileVideoCameraIcon />}
                name={result.name}
                meta={`${t.part(formatTime(result.span[0], locale, 1), formatTime(result.span[1], locale, 1))} · ${formatBytes(result.file.size, locale)}`}
              >
                <Button variant={fresh ? "default" : "outline"} onClick={() => saveBlob(result.file, result.name)}>
                  <DownloadIcon />
                  {t.download}
                </Button>
              </FileRow>
            </FileList>
            {result.audioDropped && <p className="text-sm text-muted-foreground">{messages.mediaProblems.audioDropped}</p>}
          </div>
        )}
        {result && <ContinueWith files={() => [keepMedia(result.file, result.name)]} />}
      </div>
    </div>
  );
}
