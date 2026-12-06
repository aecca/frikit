import { cn } from "cn";
import { DownloadIcon, FileVideoCameraIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ClipList } from "~/components/clip-list";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { JobProgress } from "~/components/job-progress";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { VideoIcon } from "~/components/video-icon";
import { useBrowserValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { formatBytes, moveItem } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import {
  canProcessAudio,
  canProcessVideo,
  inspectMedia,
  isAbortError,
  joinMedia,
  keepMedia,
  MediaError,
  problemOf,
  readSignature,
  releaseMedia,
} from "~/lib/media/client";
import { mediaProblem } from "~/lib/media/problems";
import { videoThumbnail } from "~/lib/media/thumbnail";
import type { MediaProblem } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import { type Clip, mergePlan, sizeChoices, sizeKey, totalDuration } from "./logic";

const texts = {
  es: {
    summary: (count: number, total: string) => `${count} ${count === 1 ? "video" : "videos"} · ${total} en total`,
    reading: "Leyendo…",
    size: "Tamaño",
    copy: "Tienen el mismo formato: se unirán rápido y sin perder calidad.",
    encode: "Tienen formatos distintos: se convertirán al mismo tamaño y tardará más.",
    needTwo: "Agrega al menos dos videos.",
    removeBad: "Quita los videos marcados para poder unir el resto.",
    merge: "Unir videos",
    working: "Uniendo…",
    download: "Descargar",
    filename: "videos-unidos",
  },
  pt: {
    summary: (count: number, total: string) => `${count} ${count === 1 ? "vídeo" : "vídeos"} · ${total} no total`,
    reading: "Lendo…",
    size: "Tamanho",
    copy: "Eles têm o mesmo formato: vão ser juntados rápido e sem perder qualidade.",
    encode: "Eles têm formatos diferentes: vão ser convertidos para o mesmo tamanho e vai demorar mais.",
    needTwo: "Adicione pelo menos dois vídeos.",
    removeBad: "Remova os vídeos marcados para juntar os outros.",
    merge: "Juntar vídeos",
    working: "Juntando…",
    download: "Baixar",
    filename: "videos-juntados",
  },
  en: {
    summary: (count: number, total: string) => `${count} ${count === 1 ? "video" : "videos"} · ${total} in total`,
    reading: "Reading…",
    size: "Size",
    copy: "They share the same format: they will be joined quickly, with no quality loss.",
    encode: "Their formats differ: they will be converted to one size, which takes longer.",
    needTwo: "Add at least two videos.",
    removeBad: "Remove the marked videos to join the rest.",
    merge: "Merge videos",
    working: "Merging…",
    download: "Download",
    filename: "merged-videos",
  },
} satisfies Record<Lang, unknown>;

type Item = { id: string; file: File; clip?: Clip; preview?: string; problem?: MediaProblem };
type Result = { file: Blob; name: string; duration: number };
type Job = { status: "idle" } | { status: "working"; progress: number | null } | { status: "failed"; problem: MediaProblem };

const capability = () => `${canProcessVideo()}:${canProcessAudio()}`;

export default function VideoMerge({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const capable = useBrowserValue(capability, "true:true");
  const [items, setItems] = useState<Item[]>([]);
  const [size, setSize] = useState<Size | null>(null);
  const [job, setJob] = useState<Job>({ status: "idle" });
  const [result, setResult] = useState<Result | null>(null);
  const store = useRef<Item[]>([]);
  const queue = useRef(Promise.resolve());
  const alive = useRef(new AbortController());
  const running = useRef<AbortController | null>(null);
  const kept = useRef<Blob | null>(null);
  const actions = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const lifetime = new AbortController();
    alive.current = lifetime;
    return () => {
      lifetime.abort();
      running.current?.abort();
      releaseMedia(kept.current);
      store.current.forEach((item) => item.preview && URL.revokeObjectURL(item.preview));
    };
  }, []);

  useEffect(() => {
    if (document.activeElement !== document.body) return;
    actions.current?.querySelector<HTMLElement>("button:enabled")?.focus();
  }, [job.status, result]);

  function commit(next: Item[]) {
    store.current = next;
    setItems(next);
  }

  function update(itemId: string, patch: Partial<Item>) {
    if (!store.current.some((item) => item.id === itemId)) {
      if (patch.preview) URL.revokeObjectURL(patch.preview);
      return;
    }
    commit(store.current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  function discard() {
    running.current?.abort();
    running.current = null;
    releaseMedia(kept.current);
    kept.current = null;
    setResult(null);
    setJob({ status: "idle" });
  }

  async function load(item: Item) {
    const signal = alive.current.signal;
    if (signal.aborted || !store.current.some((other) => other.id === item.id)) return;
    try {
      const info = await inspectMedia(item.file, { signal });
      if (!info.video) throw new MediaError("no-video");
      if (!(info.duration > 0)) throw new MediaError("unreadable");
      const signature = await readSignature(item.file, { signal });
      update(item.id, { clip: { info: { ...info, video: info.video }, signature } });
      const preview = await videoThumbnail(item.file, info, signal).catch(() => null);
      if (preview) update(item.id, { preview });
    } catch (error) {
      if (!signal.aborted) update(item.id, { problem: problemOf(error) });
    }
  }

  function add(files: File[]) {
    discard();
    const added = files.map((file) => ({ id: crypto.randomUUID(), file }));
    commit([...store.current, ...added]);
    for (const item of added) queue.current = queue.current.then(() => load(item));
  }

  function move(from: number, to: number) {
    discard();
    commit(moveItem(store.current, from, to));
  }

  function remove(itemId: string) {
    discard();
    const item = store.current.find((other) => other.id === itemId);
    if (item?.preview) URL.revokeObjectURL(item.preview);
    commit(store.current.filter((other) => other.id !== itemId));
  }

  const ready = items.flatMap((item) => (item.clip ? [{ item, clip: item.clip }] : []));
  const clips = ready.map((entry) => entry.clip);
  const [video, audio] = capable.split(":").map((value) => value === "true");
  const plan = mergePlan(clips, size, { video, audio });
  const blocked = new Map(plan.blocked.map((entry) => [ready[entry.index].item.id, entry.problem]));
  const loading = items.some((item) => !item.clip && !item.problem);
  const marked = items.some((item) => item.problem) || blocked.size > 0;
  const choices = sizeChoices(clips);
  const working = job.status === "working";

  async function merge() {
    discard();
    const controller = new AbortController();
    running.current = controller;
    const name = `${t.filename}.${plan.recipe.container}`;
    setJob({ status: "working", progress: 0 });
    try {
      const joined = await joinMedia(
        ready.map((entry) => entry.item.file),
        plan.recipe,
        {
          signal: controller.signal,
          onProgress: (progress) => {
            if (!controller.signal.aborted) setJob({ status: "working", progress });
          },
        },
      );
      if (controller.signal.aborted) {
        releaseMedia(joined.file);
        return;
      }
      kept.current = joined.file;
      setResult({ file: joined.file, name, duration: joined.duration });
      setJob({ status: "idle" });
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) setJob({ status: "failed", problem: problemOf(error) });
    } finally {
      if (running.current === controller) running.current = null;
    }
  }

  if (items.length === 0) return <FileDrop lang={lang} kind="video" multiple onFiles={add} />;

  function meta(item: Item) {
    const problem = item.problem ?? blocked.get(item.id);
    if (problem) return <span className="text-destructive">{mediaProblem(lang, problem, "video")}</span>;
    if (!item.clip) return t.reading;
    const { duration, video } = item.clip.info;
    return `${formatTime(duration, locale)} · ${video.width} × ${video.height} · ${formatBytes(item.file.size, locale)}`;
  }

  const dimensions = (value: Size) => `${value.width} × ${value.height}`;
  const hint = loading
    ? null
    : marked
      ? t.removeBad
      : clips.length < 2
        ? t.needTwo
        : plan.mode === "copy"
          ? t.copy
          : t.encode;

  return (
    <div className="grid gap-6">
      <div inert={working} className={cn("grid gap-5", working && "opacity-50")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted-foreground tabular-nums">{t.summary(items.length, formatTime(totalDuration(clips), locale))}</p>
          <FileDrop lang={lang} kind="video" multiple compact onFiles={add} />
        </div>
        <ClipList
          lang={lang}
          clips={items.map((item) => ({
            id: item.id,
            name: item.file.name,
            icon: <VideoIcon />,
            preview: item.preview,
            meta: meta(item),
          }))}
          onMove={move}
          onRemove={remove}
        />
        {plan.mode === "encode" && choices.length > 1 && !marked && (
          <div className="grid w-full gap-2 sm:w-60">
            <Label htmlFor={`${id}-size`}>{t.size}</Label>
            <Select
              items={choices.map((choice) => ({ value: sizeKey(choice), label: dimensions(choice) }))}
              value={sizeKey(plan.size)}
              onValueChange={(value: string | null) => {
                const next = choices.find((choice) => sizeKey(choice) === value);
                if (!next) return;
                discard();
                setSize(next);
              }}
            >
              <SelectTrigger id={`${id}-size`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {choices.map((choice) => (
                  <SelectItem key={sizeKey(choice)} value={sizeKey(choice)} label={dimensions(choice)}>
                    {dimensions(choice)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      <div ref={actions} className="grid gap-4">
        {working ? (
          <JobProgress lang={lang} label={t.working} value={job.progress} onCancel={discard} />
        ) : result ? (
          <>
            <FileList>
              <FileRow
                icon={<FileVideoCameraIcon />}
                name={result.name}
                meta={`${formatTime(result.duration, locale)} · ${formatBytes(result.file.size, locale)}`}
              >
                <Button onClick={() => saveBlob(result.file, result.name)}>
                  <DownloadIcon />
                  {t.download}
                </Button>
              </FileRow>
            </FileList>
            <ContinueWith files={() => [keepMedia(result.file, result.name)]} />
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button size="lg" disabled={loading || marked || clips.length < 2} onClick={merge}>
              {t.merge}
            </Button>
            {job.status === "failed" ? (
              <p role="alert" className="text-sm text-pretty text-destructive">
                {mediaProblem(lang, job.problem, "video")}
              </p>
            ) : (
              <p aria-live="polite" className="text-sm text-pretty text-muted-foreground">
                {hint}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
