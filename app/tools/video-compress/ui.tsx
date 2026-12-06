import { cn } from "cn";
import { DownloadIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { JobProgress } from "~/components/job-progress";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { VideoIcon } from "~/components/video-icon";
import { useBrowserValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { formatBytes, outputName } from "~/lib/files";
import { canProcessVideo, convertMedia, inspectMedia, isAbortError, keepMedia, problemOf, releaseMedia } from "~/lib/media/client";
import { audioDroppedNote, mediaProblem } from "~/lib/media/problems";
import { videoThumbnail } from "~/lib/media/thumbnail";
import type { MediaInfo, MediaProblem, VideoMedia } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import {
  compressPlan,
  initialChoice,
  type Preset,
  presetIds,
  type Resolution,
  resolutionChoices,
  roundedLeft,
  savedShare,
  scaledSize,
  secondsLeft,
} from "./logic";

type Left = { value: number; unit: "s" | "min" };

const texts = {
  es: {
    reading: "Leyendo…",
    quality: "Calidad",
    presets: { small: "Básica", balanced: "Buena", high: "Alta" },
    resolution: "Resolución",
    original: "Original",
    estimate: (size: string, share: string) => `Quedará en unos ${size}, un ${share} menos.`,
    noGain: "Con esta opción no bajaría de peso: el video ya está bien comprimido.",
    lighter: "Elige una calidad o una resolución menor.",
    compress: "Comprimir",
    working: "Comprimiendo…",
    left: ({ value, unit }: Left) => (unit === "min" && value === 1 ? "falta 1 min" : `faltan unos ${value} ${unit}`),
    done: (size: string, share: string) => `Listo: ahora pesa ${size}, un ${share} menos.`,
    bigger: "No se pudo reducir: el video ya estaba bien comprimido.",
    download: "Descargar",
    again: "Comprimir otro video",
    suffix: "-comprimido",
  },
  pt: {
    reading: "Lendo…",
    quality: "Qualidade",
    presets: { small: "Básica", balanced: "Boa", high: "Alta" },
    resolution: "Resolução",
    original: "Original",
    estimate: (size: string, share: string) => `Vai ficar com cerca de ${size}, ${share} menor.`,
    noGain: "Com esta opção ele não diminuiria: o vídeo já está bem comprimido.",
    lighter: "Escolha uma qualidade ou uma resolução menor.",
    compress: "Comprimir",
    working: "Comprimindo…",
    left: ({ value, unit }: Left) => (unit === "min" && value === 1 ? "falta 1 min" : `faltam cerca de ${value} ${unit}`),
    done: (size: string, share: string) => `Pronto: agora tem ${size}, ${share} menor.`,
    bigger: "Não deu para reduzir: o vídeo já estava bem comprimido.",
    download: "Baixar",
    again: "Comprimir outro vídeo",
    suffix: "-comprimido",
  },
  en: {
    reading: "Reading…",
    quality: "Quality",
    presets: { small: "Basic", balanced: "Good", high: "High" },
    resolution: "Resolution",
    original: "Original",
    estimate: (size: string, share: string) => `It will be about ${size}, ${share} smaller.`,
    noGain: "This option would not make it smaller: the video is already well compressed.",
    lighter: "Choose a lower quality or resolution.",
    compress: "Compress",
    working: "Compressing…",
    left: ({ value, unit }: Left) => `about ${value} ${unit} left`,
    done: (size: string, share: string) => `Done: it is now ${size}, ${share} smaller.`,
    bigger: "It could not be made smaller: the video was already well compressed.",
    download: "Download",
    again: "Compress another video",
    suffix: "-compressed",
  },
} satisfies Record<Lang, unknown>;

type Job =
  | { status: "idle" }
  | { status: "working"; progress: number | null; started: number; now: number }
  | { status: "done"; file: Blob; audioDropped: boolean }
  | { status: "bigger" }
  | { status: "failed"; problem: MediaProblem };

function videoIssue(info: MediaInfo): MediaProblem | null {
  if (!info.video) return "no-video";
  if (!(info.duration > 0)) return "unreadable";
  if (!info.video.canDecode) return "video-codec";
  return null;
}

export default function VideoCompress({ lang }: { lang: Lang }) {
  const capable = useBrowserValue(canProcessVideo, true);
  const [source, setSource] = useState<{ id: string; file: File } | null>(null);
  const drop = useRef<HTMLDivElement>(null);
  const restarted = useRef(false);

  useEffect(() => {
    if (source || !restarted.current) return;
    restarted.current = false;
    drop.current?.querySelector("button")?.focus();
  }, [source]);

  function choose(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  function restart() {
    restarted.current = true;
    setSource(null);
  }

  if (!capable) {
    return (
      <p role="alert" className="max-w-xl py-6 text-pretty">
        {mediaProblem(lang, "browser", "video")}
      </p>
    );
  }
  if (!source) {
    return (
      <div ref={drop}>
        <FileDrop lang={lang} kind="video" onFiles={choose} />
      </div>
    );
  }
  return <Compressor key={source.id} lang={lang} file={source.file} onFiles={choose} onReset={restart} />;
}

function Compressor({
  lang,
  file,
  onFiles,
  onReset,
}: {
  lang: Lang;
  file: File;
  onFiles: (files: File[]) => void;
  onReset: () => void;
}) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [info, setInfo] = useState<VideoMedia | null>(null);
  const [problem, setProblem] = useState<MediaProblem | null>(null);
  const [thumbnail, setThumbnail] = useState<string | null>(null);
  const [preset, setPreset] = useState<Preset>("balanced");
  const [resolution, setResolution] = useState<Resolution>("original");
  const [job, setJob] = useState<Job>({ status: "idle" });
  const running = useRef<AbortController | null>(null);
  const kept = useRef<Blob | null>(null);
  const actions = useRef<HTMLDivElement>(null);
  const settings = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const abort = new AbortController();
    let preview: string | null = null;
    async function load() {
      let media: MediaInfo;
      try {
        media = await inspectMedia(file, { signal: abort.signal });
      } catch (error) {
        if (!abort.signal.aborted) setProblem(problemOf(error));
        return;
      }
      const issue = videoIssue(media);
      if (issue || !media.video) {
        setProblem(issue ?? "no-video");
        return;
      }
      const loaded = { ...media, video: media.video };
      const choice = initialChoice(loaded);
      setInfo(loaded);
      setPreset(choice.preset);
      setResolution(choice.resolution);
      preview = await videoThumbnail(file, media, abort.signal).catch(() => null);
      if (preview) setThumbnail(preview);
    }
    void load();
    return () => {
      abort.abort();
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [file]);

  useEffect(() => {
    return () => {
      running.current?.abort();
      releaseMedia(kept.current);
    };
  }, []);

  useEffect(() => {
    if (!info || document.activeElement !== document.body) return;
    const next = actions.current?.querySelector<HTMLElement>("button:enabled") ?? settings.current?.querySelector<HTMLElement>("[data-checked]");
    next?.focus();
  }, [info, job.status]);

  const percent = (share: number) => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(share);
  const dimensions = (width: number, height: number) => `${width}\u00a0×\u00a0${height}`;
  const bytes = (value: number) => formatBytes(value, locale);

  function discard() {
    releaseMedia(kept.current);
    kept.current = null;
    setJob({ status: "idle" });
  }

  async function start() {
    if (!info) return;
    discard();
    const plan = compressPlan(info, preset, resolution);
    const abort = new AbortController();
    running.current = abort;
    const started = performance.now();
    setJob({ status: "working", progress: null, started, now: started });
    try {
      const output = await convertMedia(file, plan.recipe, {
        signal: abort.signal,
        onProgress: (progress) => {
          if (!abort.signal.aborted) setJob({ status: "working", progress, started, now: performance.now() });
        },
      });
      if (abort.signal.aborted) {
        releaseMedia(output.file);
        return;
      }
      if (output.file.size >= file.size) {
        releaseMedia(output.file);
        setJob({ status: "bigger" });
        return;
      }
      kept.current = output.file;
      setJob({ status: "done", file: output.file, audioDropped: output.audioDropped });
    } catch (error) {
      if (!isAbortError(error)) setJob({ status: "failed", problem: problemOf(error) });
    } finally {
      if (running.current === abort) running.current = null;
    }
  }

  function cancel() {
    running.current?.abort();
    running.current = null;
    setJob({ status: "idle" });
  }

  const meta = problem ? (
    <span className="text-destructive">{mediaProblem(lang, problem, "video")}</span>
  ) : info ? (
    `${formatTime(info.duration, locale)} · ${dimensions(info.video.width, info.video.height)} · ${bytes(file.size)}`
  ) : (
    t.reading
  );

  const header = (
    <FileList>
      <FileRow preview={thumbnail ?? undefined} icon={<VideoIcon />} name={file.name} meta={meta}>
        <FileDrop lang={lang} kind="video" compact onFiles={onFiles} />
      </FileRow>
    </FileList>
  );

  if (!info) return header;

  const choices = resolutionChoices(info.video);
  const options: Resolution[] = ["original", ...choices];
  const plan = compressPlan(info, preset, resolution);
  const lighter = presetIds.some((other) => options.some((size) => compressPlan(info, other, size).worthIt));
  const working = job.status === "working";
  const shortName = (value: Resolution) => (value === "original" ? t.original : `${value}p`);

  const resolutionLabel = (value: Resolution) => {
    const { size } = scaledSize(info.video, value);
    return (
      <>
        <span>{shortName(value)}</span>
        <span className="text-muted-foreground">{dimensions(size.width, size.height)}</span>
      </>
    );
  };

  function statusText() {
    if (job.status === "done") {
      const done = t.done(bytes(job.file.size), percent(savedShare(file.size, job.file.size)));
      return job.audioDropped ? `${done} ${audioDroppedNote(lang)}` : done;
    }
    if (job.status === "bigger") return t.bigger;
    if (job.status === "failed") return mediaProblem(lang, job.problem, "video");
    if (job.status === "working") return "";
    if (plan.worthIt) return t.estimate(bytes(plan.bytes), percent(savedShare(file.size, plan.bytes)));
    return lighter ? `${t.noGain} ${t.lighter}` : t.noGain;
  }

  const left = job.status === "working" ? secondsLeft((job.now - job.started) / 1000, job.progress) : null;

  return (
    <div className="grid gap-6">
      {header}
      <div ref={settings} inert={working} className={cn("flex flex-wrap items-end gap-x-8 gap-y-5", working && "opacity-50")}>
        <div className="grid gap-2">
          <span id={`${id}-quality`} className="text-sm leading-none font-medium">
            {t.quality}
          </span>
          <div className="flex h-10 items-center">
            <SegmentedControl
              aria-labelledby={`${id}-quality`}
              value={preset}
              onValueChange={(next) => {
                discard();
                setPreset(next);
              }}
              options={presetIds.map((value) => ({ value, label: t.presets[value] }))}
            />
          </div>
        </div>
        {choices.length > 0 && (
          <div className="grid w-full gap-2 sm:w-60">
            <Label htmlFor={`${id}-resolution`}>{t.resolution}</Label>
            <Select
              items={options.map((value) => ({ value: String(value), label: shortName(value) }))}
              value={String(resolution)}
              onValueChange={(value: string | null) => {
                if (!value) return;
                discard();
                setResolution(value === "original" ? "original" : Number(value));
              }}
            >
              <SelectTrigger id={`${id}-resolution`} className="w-full">
                <SelectValue className="min-w-0 gap-2">{resolutionLabel(resolution)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {options.map((value) => (
                  <SelectItem key={String(value)} value={String(value)} label={shortName(value)}>
                    {() => resolutionLabel(value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      <div ref={actions} className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {job.status === "working" ? (
          <div className="w-full">
            <JobProgress
              lang={lang}
              label={left === null ? t.working : `${t.working} ${t.left(roundedLeft(left))}`}
              value={job.progress}
              onCancel={cancel}
            />
          </div>
        ) : job.status === "done" ? (
          <>
            <Button size="lg" onClick={() => saveBlob(job.file, outputName(file.name, "mp4", t.suffix))}>
              <DownloadIcon />
              {t.download}
            </Button>
            <Button size="lg" variant="outline" onClick={onReset}>
              {t.again}
            </Button>
          </>
        ) : job.status === "bigger" ? (
          <Button size="lg" variant="outline" onClick={onReset}>
            {t.again}
          </Button>
        ) : (
          <Button size="lg" disabled={!plan.worthIt} onClick={start}>
            {t.compress}
          </Button>
        )}
        <p
          aria-live="polite"
          className={cn(
            "text-sm text-pretty",
            job.status === "failed" ? "text-destructive" : job.status === "idle" ? "text-muted-foreground" : "text-foreground",
          )}
        >
          {statusText()}
        </p>
      </div>
      {job.status === "done" && (
        <ContinueWith files={() => [keepMedia(job.file, outputName(file.name, "mp4", t.suffix))]} />
      )}
    </div>
  );
}
