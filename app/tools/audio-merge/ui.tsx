import { cn } from "cn";
import { DownloadIcon, FileMusicIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ClipList } from "~/components/clip-list";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { JobProgress } from "~/components/job-progress";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useBrowserValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { formatBytes, moveItem } from "~/lib/files";
import { type Target, targets } from "~/lib/media/audio-conversion";
import {
  canProcessAudio,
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
import { extensionLabel, type MediaProblem } from "~/lib/media/types";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import { audioMergePlan, mergedLength, type Pause, pauses, type Track } from "./logic";

const texts = {
  es: {
    summary: (count: number, total: string) => `${count} ${count === 1 ? "audio" : "audios"} · ${total} en total`,
    reading: "Leyendo…",
    format: "Formato",
    pause: "Pausa entre audios",
    none: "Ninguna",
    copy: "Tienen el mismo formato: se unirán sin perder calidad.",
    needTwo: "Agrega al menos dos audios.",
    removeBad: "Quita los audios marcados para poder unir el resto.",
    merge: "Unir audios",
    working: "Uniendo…",
    download: "Descargar",
    filename: "audios-unidos",
  },
  pt: {
    summary: (count: number, total: string) => `${count} ${count === 1 ? "áudio" : "áudios"} · ${total} no total`,
    reading: "Lendo…",
    format: "Formato",
    pause: "Pausa entre os áudios",
    none: "Nenhuma",
    copy: "Eles têm o mesmo formato: vão ser juntados sem perder qualidade.",
    needTwo: "Adicione pelo menos dois áudios.",
    removeBad: "Remova os áudios marcados para juntar os outros.",
    merge: "Juntar áudios",
    working: "Juntando…",
    download: "Baixar",
    filename: "audios-juntados",
  },
  en: {
    summary: (count: number, total: string) => `${count} ${count === 1 ? "file" : "files"} · ${total} in total`,
    reading: "Reading…",
    format: "Format",
    pause: "Pause between files",
    none: "None",
    copy: "They share the same format: they will be joined with no quality loss.",
    needTwo: "Add at least two audio files.",
    removeBad: "Remove the marked files to join the rest.",
    merge: "Merge audio",
    working: "Merging…",
    download: "Download",
    filename: "merged-audio",
  },
} satisfies Record<Lang, unknown>;

type Item = { id: string; file: File; track?: Track; problem?: MediaProblem };
type Result = { file: Blob; name: string; duration: number };
type Job = { status: "idle" } | { status: "working"; progress: number | null } | { status: "failed"; problem: MediaProblem };

export default function AudioMerge({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const capable = useBrowserValue(canProcessAudio, true);
  const [items, setItems] = useState<Item[]>([]);
  const [target, setTarget] = useState<Target>("mp3");
  const [pause, setPause] = useState<Pause>(0);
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
      if (!info.audio) throw new MediaError("no-audio");
      if (!(info.duration > 0)) throw new MediaError("unreadable");
      const signature = await readSignature(item.file, { signal });
      update(item.id, { track: { info, signature } });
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
    commit(store.current.filter((other) => other.id !== itemId));
  }

  const ready = items.flatMap((item) => (item.track ? [{ item, track: item.track }] : []));
  const tracks = ready.map((entry) => entry.track);
  const plan = audioMergePlan(tracks, target, pause, capable);
  const blocked = new Map(plan.blocked.map((entry) => [ready[entry.index].item.id, entry.problem]));
  const loading = items.some((item) => !item.track && !item.problem);
  const marked = items.some((item) => item.problem) || blocked.size > 0;
  const working = job.status === "working";

  async function merge() {
    discard();
    const controller = new AbortController();
    running.current = controller;
    const name = `${t.filename}.${target}`;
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

  if (items.length === 0) return <FileDrop lang={lang} kind="audio" multiple onFiles={add} />;

  function meta(item: Item) {
    const problem = item.problem ?? blocked.get(item.id);
    if (problem) return <span className="text-destructive">{mediaProblem(lang, problem, "audio")}</span>;
    if (!item.track) return t.reading;
    return `${formatTime(item.track.info.duration, locale)} · ${formatBytes(item.file.size, locale)}`;
  }

  const hint = loading ? null : marked ? t.removeBad : tracks.length < 2 ? t.needTwo : plan.copy ? t.copy : null;

  return (
    <div className="grid gap-6">
      <div inert={working} className={cn("grid gap-5", working && "opacity-50")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted-foreground tabular-nums">{t.summary(items.length, formatTime(mergedLength(tracks, pause), locale))}</p>
          <FileDrop lang={lang} kind="audio" multiple compact onFiles={add} />
        </div>
        <ClipList
          lang={lang}
          clips={items.map((item) => ({ id: item.id, name: item.file.name, icon: <FileMusicIcon />, meta: meta(item) }))}
          onMove={move}
          onRemove={remove}
        />
        <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
          <div className="grid gap-2">
            <span id={`${id}-format`} className="text-sm font-medium">
              {t.format}
            </span>
            <SegmentedControl
              aria-labelledby={`${id}-format`}
              value={target}
              onValueChange={(next) => {
                discard();
                setTarget(next);
              }}
              options={targets.map((value) => ({ value, label: extensionLabel(value) }))}
            />
          </div>
          <div className="grid gap-2">
            <span id={`${id}-pause`} className="text-sm font-medium">
              {t.pause}
            </span>
            <SegmentedControl
              aria-labelledby={`${id}-pause`}
              value={String(pause)}
              onValueChange={(next) => {
                discard();
                setPause(pauses.find((value) => String(value) === next) ?? 0);
              }}
              options={pauses.map((value) => ({
                value: String(value),
                label: value === 0 ? t.none : `${formatNumber(value, locale)} s`,
              }))}
            />
          </div>
        </div>
      </div>
      <div ref={actions} className="grid gap-4">
        {working ? (
          <JobProgress lang={lang} label={t.working} value={job.progress} onCancel={discard} />
        ) : result ? (
          <>
            <FileList>
              <FileRow
                icon={<FileMusicIcon />}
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
            <Button size="lg" disabled={loading || marked || tracks.length < 2} onClick={merge}>
              {t.merge}
            </Button>
            {job.status === "failed" ? (
              <p role="alert" className="text-sm text-pretty text-destructive">
                {mediaProblem(lang, job.problem, "audio")}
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
