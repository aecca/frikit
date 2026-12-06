import { DownloadIcon, XIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { VideoIcon } from "~/components/video-icon";
import { saveBlob } from "~/lib/download";
import { formatBytes, outputName } from "~/lib/files";
import { canProcessVideo, convertMedia, inspectMedia, keepMedia, MediaError, problemOf, releaseMedia } from "~/lib/media/client";
import { audioDroppedNote, mediaProblem } from "~/lib/media/problems";
import { videoThumbnail } from "~/lib/media/thumbnail";
import { codecLabel, extensionLabel, type MediaInfo, type MediaProblem } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { fitsInZip, zipBlobs } from "~/lib/zip";
import { convertPlan, type Target, targets, type VideoStep } from "./logic";

type Result = { target: Target; file: Blob; step: VideoStep; audioDropped: boolean };
type Item = {
  id: string;
  file: File;
  info?: MediaInfo;
  thumbnail?: string | null;
  state: "waiting" | "working" | "done" | "failed";
  progress: number | null;
  result?: Result;
  problem?: MediaProblem;
};

const texts = {
  es: {
    format: "Formato",
    waiting: "En espera",
    working: "Convirtiendo…",
    copied: "Sin recomprimir: misma calidad.",
    kept: (codec: string) => `Sigue en ${codec}: tu navegador no puede convertirlo.`,
    download: "Descargar",
    downloadAll: "Descargar todo",
    remove: "Quitar",
    done: (count: number, size: string) => (count === 1 ? `Listo: 1 video, ${size}.` : `Listo: ${count} videos, ${size}.`),
    suffix: "-convertido",
    zipName: "videos-convertidos.zip",
  },
  pt: {
    format: "Formato",
    waiting: "Na fila",
    working: "Convertendo…",
    copied: "Sem recompressão: mesma qualidade.",
    kept: (codec: string) => `Continua em ${codec}: seu navegador não consegue convertê-lo.`,
    download: "Baixar",
    downloadAll: "Baixar tudo",
    remove: "Remover",
    done: (count: number, size: string) => (count === 1 ? `Pronto: 1 vídeo, ${size}.` : `Pronto: ${count} vídeos, ${size}.`),
    suffix: "-convertido",
    zipName: "videos-convertidos.zip",
  },
  en: {
    format: "Format",
    waiting: "Waiting",
    working: "Converting…",
    copied: "No re-encoding: same quality.",
    kept: (codec: string) => `Still ${codec}: your browser cannot convert it.`,
    download: "Download",
    downloadAll: "Download all",
    remove: "Remove",
    done: (count: number, size: string) => (count === 1 ? `Done: 1 video, ${size}.` : `Done: ${count} videos, ${size}.`),
    suffix: "-converted",
    zipName: "converted-videos.zip",
  },
} satisfies Record<Lang, unknown>;

export default function VideoConvert({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [target, setTarget] = useState<Target>("mp4");
  const job = useRef<{ id: string; abort: AbortController } | null>(null);
  const latest = useRef(items);
  const thumbnails = useRef(new Set<string>());
  const empty = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const refocus = useRef<number | null>(null);

  useEffect(() => {
    latest.current = items;
  }, [items]);

  useEffect(() => {
    const urls = thumbnails.current;
    return () => {
      job.current?.abort.abort();
      latest.current.forEach((item) => releaseMedia(item.result?.file));
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  useEffect(() => {
    const index = refocus.current;
    refocus.current = null;
    if (index === null) {
      if (document.activeElement === document.body) more.current?.querySelector("button")?.focus();
      return;
    }
    const rows = list.current?.querySelectorAll("li") ?? [];
    const buttons = rows[Math.min(index, rows.length - 1)]?.querySelectorAll("button");
    (buttons?.[buttons.length - 1] ?? empty.current?.querySelector("button"))?.focus();
  }, [items.length]);

  useEffect(() => {
    if (job.current) return;
    const next = items.find((item) => item.state === "waiting");
    if (next) void convert(next, target);
  }, [items, target]);

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  async function convert(item: Item, goal: Target) {
    const abort = new AbortController();
    job.current = { id: item.id, abort };
    const settle = (patch: Partial<Item>) => {
      if (job.current?.abort === abort) job.current = null;
      update(item.id, patch);
    };
    update(item.id, { state: "working", progress: null, problem: undefined });
    try {
      const info = item.info ?? (await inspectMedia(item.file, { signal: abort.signal }));
      if (item.thumbnail === undefined) {
        const thumbnail = await videoThumbnail(item.file, info, abort.signal).catch(() => null);
        if (abort.signal.aborted) return;
        if (thumbnail) thumbnails.current.add(thumbnail);
        update(item.id, { info, thumbnail });
      }
      const plan = convertPlan(info, goal, canProcessVideo());
      if ("problem" in plan) throw new MediaError(plan.problem);
      const output = await convertMedia(item.file, plan.recipe, {
        signal: abort.signal,
        onProgress: (progress) => {
          if (!abort.signal.aborted) update(item.id, { progress });
        },
      });
      if (abort.signal.aborted) {
        releaseMedia(output.file);
        return;
      }
      settle({ info, state: "done", result: { target: goal, file: output.file, step: plan.video, audioDropped: output.audioDropped } });
    } catch (error) {
      if (abort.signal.aborted) return;
      settle({ state: "failed", problem: problemOf(error) });
    }
  }

  function stop() {
    job.current?.abort.abort();
    job.current = null;
  }

  function add(files: File[]) {
    const added = files.map((file): Item => ({ id: crypto.randomUUID(), file, state: "waiting", progress: null }));
    setItems((current) => [...current, ...added]);
  }

  function remove(item: Item) {
    if (job.current?.id === item.id) stop();
    releaseMedia(item.result?.file);
    if (item.thumbnail) {
      URL.revokeObjectURL(item.thumbnail);
      thumbnails.current.delete(item.thumbnail);
    }
    refocus.current = items.findIndex((other) => other.id === item.id);
    setItems((current) => current.filter((other) => other.id !== item.id));
  }

  function changeTarget(next: Target) {
    if (next === target) return;
    stop();
    items.forEach((item) => releaseMedia(item.result?.file));
    setItems((current) => current.map((item) => ({ ...item, state: "waiting", progress: null, result: undefined, problem: undefined })));
    setTarget(next);
  }

  const done = items.filter((item): item is Item & { result: Result } => item.state === "done" && item.result !== undefined);
  const busy = items.some((item) => item.state === "waiting" || item.state === "working");
  const nameOf = (item: Item & { result: Result }) => outputName(item.file.name, item.result.target, t.suffix);
  const percent = (value: number) => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(value);
  const bytes = (value: number) => formatBytes(value, locale);

  async function downloadAll() {
    if (done.length === 1 || !fitsInZip(done.map((item) => item.result.file.size))) {
      done.forEach((item) => saveBlob(item.result.file, nameOf(item)));
      return;
    }
    saveBlob(await zipBlobs(done.map((item) => ({ name: nameOf(item), blob: item.result.file }))), t.zipName);
  }

  function meta(item: Item) {
    const size = bytes(item.file.size);
    if (item.state === "failed") return <span className="text-destructive">{mediaProblem(lang, item.problem ?? "failed", "video")}</span>;
    if (item.state === "waiting") return `${size} · ${t.waiting}`;
    if (item.state === "working" || !item.result) {
      return `${size} · ${t.working}${item.progress === null ? "" : ` ${percent(item.progress)}`}`;
    }
    const { result } = item;
    const codec = codecLabel(item.info?.video?.codec ?? null) ?? "";
    const notes = [
      result.step === "copy" ? t.copied : result.step === "keep" ? t.kept(codec) : null,
      result.audioDropped ? audioDroppedNote(lang) : null,
    ].filter((note) => note !== null);
    return (
      <>
        {`${extensionLabel(result.target)} · ${bytes(result.file.size)}`}
        {notes.map((note) => (
          <span key={note} className="block">
            {note}
          </span>
        ))}
      </>
    );
  }

  if (items.length === 0) {
    return (
      <div ref={empty}>
        <FileDrop lang={lang} kind="video" multiple onFiles={add} />
      </div>
    );
  }

  const total = done.reduce((sum, item) => sum + item.result.file.size, 0);
  const outputs = items.filter((item) => item.state !== "failed").length;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <div className="grid gap-2">
          <span id={`${id}-format`} className="text-sm font-medium">
            {t.format}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-format`}
            value={target}
            onValueChange={changeTarget}
            options={targets.map((value) => ({ value, label: extensionLabel(value) }))}
          />
        </div>
        <div ref={more} className="ml-auto">
          <FileDrop lang={lang} kind="video" multiple compact onFiles={add} />
        </div>
      </div>
      <div ref={list}>
        <FileList>
          {items.map((item) => {
            const result = item.state === "done" ? item.result : undefined;
            return (
              <FileRow
                key={item.id}
                preview={item.thumbnail ?? undefined}
                icon={<VideoIcon />}
                name={item.file.name}
                meta={meta(item)}
              >
                {result && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${t.download}: ${item.file.name}`}
                    onClick={() => saveBlob(result.file, nameOf({ ...item, result }))}
                  >
                    <DownloadIcon />
                  </Button>
                )}
                <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${item.file.name}`} onClick={() => remove(item)}>
                  <XIcon />
                </Button>
              </FileRow>
            );
          })}
        </FileList>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button size="lg" disabled={busy || done.length === 0} onClick={downloadAll}>
          <DownloadIcon />
          {outputs > 1 ? t.downloadAll : t.download}
        </Button>
        <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
          {!busy && done.length > 0 ? t.done(done.length, bytes(total)) : ""}
        </p>
      </div>
      {!busy && done.length > 0 && (
        <ContinueWith
          files={() => done.map((item) => keepMedia(item.result.file, nameOf(item)))}
        />
      )}
    </div>
  );
}
