import { DownloadIcon, FileMusicIcon, FileVideoCameraIcon, XIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { Button } from "~/components/ui/button";
import { Progress } from "~/components/ui/progress";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { saveBlob } from "~/lib/download";
import { formatBytes, outputName } from "~/lib/files";
import { bitrateOf, id3Size, levels, planConversion, type Settings, settingsKey, targets } from "~/lib/media/audio-conversion";
import { convertMedia, inspectMedia, keepMedia, problemOf, releaseMedia } from "~/lib/media/client";
import { mediaProblem } from "~/lib/media/problems";
import { extensionLabel, type MediaInfo, type MediaProblem } from "~/lib/media/types";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { formatTime } from "~/lib/time";
import { zipBlobs } from "~/lib/zip";

type Kind = "video" | "audio";
type Converted = { key: string; blob: Blob; kept: boolean; copied: boolean };
type Failed = { key: string; problem: MediaProblem };
type Item = { id: string; file: File; info?: MediaInfo; tagSize?: number; problem?: MediaProblem; result?: Converted | Failed };
type Done = Item & { result: Converted };
type Job = { id: string; key: string; controller: AbortController };

const texts = {
  es: {
    format: "Formato",
    quality: "Calidad",
    levels: { normal: "Normal", high: "Alta", max: "Máxima" },
    waiting: "En espera",
    converting: (name: string) => `Convirtiendo ${name}`,
    kept: (format: string) => `Ya estaba en ${format}`,
    copied: "Copiado sin perder calidad",
    unsupported: "Tu navegador no puede leer este formato.",
    onlyWav: "Tu navegador solo puede convertir archivos WAV. Para los demás, usa Chrome, Edge o Safari actualizados.",
    download: "Descargar",
    downloadAll: "Descargar todo",
    remove: "Quitar",
    weight: (count: number, sizes: string) => `${count === 1 ? "Peso" : "Peso total"}: ${sizes}.`,
    suffix: "-convertido",
    zipName: { video: "audios-de-videos.zip", audio: "audios-convertidos.zip" },
  },
  pt: {
    format: "Formato",
    quality: "Qualidade",
    levels: { normal: "Normal", high: "Alta", max: "Máxima" },
    waiting: "Na fila",
    converting: (name: string) => `Convertendo ${name}`,
    kept: (format: string) => `Já estava em ${format}`,
    copied: "Copiado sem perder qualidade",
    unsupported: "Seu navegador não consegue ler este formato.",
    onlyWav: "Seu navegador só consegue converter arquivos WAV. Para os outros, use o Chrome, o Edge ou o Safari atualizados.",
    download: "Baixar",
    downloadAll: "Baixar tudo",
    remove: "Remover",
    weight: (count: number, sizes: string) => `${count === 1 ? "Peso" : "Peso total"}: ${sizes}.`,
    suffix: "-convertido",
    zipName: { video: "audios-dos-videos.zip", audio: "audios-convertidos.zip" },
  },
  en: {
    format: "Format",
    quality: "Quality",
    levels: { normal: "Normal", high: "High", max: "Maximum" },
    waiting: "Waiting",
    converting: (name: string) => `Converting ${name}`,
    kept: (format: string) => `Already ${format}`,
    copied: "Copied with no quality loss",
    unsupported: "Your browser cannot read this format.",
    onlyWav: "Your browser can only convert WAV files. For the others, use an up-to-date Chrome, Edge or Safari.",
    download: "Download",
    downloadAll: "Download all",
    remove: "Remove",
    weight: (count: number, sizes: string) => `${count === 1 ? "File size" : "Total file size"}: ${sizes}.`,
    suffix: "-converted",
    zipName: { video: "audio-from-videos.zip", audio: "converted-audio.zip" },
  },
};

async function readTagSize(file: File) {
  return id3Size(new Uint8Array(await file.slice(0, 10).arrayBuffer()));
}

function release(result: Item["result"]) {
  if (result && "blob" in result) releaseMedia(result.blob);
}

export function AudioBatch({ lang, kind }: { lang: Lang; kind: Kind }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [settings, setSettings] = useState<Settings>({ target: "mp3", level: "high" });
  const [progress, setProgress] = useState<{ id: string; value: number | null } | null>(null);
  const store = useRef<Item[]>([]);
  const chosen = useRef(settings);
  const job = useRef<Job | null>(null);
  const running = useRef(false);
  const alive = useRef(true);
  const root = useRef<HTMLDivElement>(null);
  const key = settingsKey(settings);
  const mono = items.length > 0 && items.every((item) => item.info?.audio?.channels === 1);
  const bitrate = bitrateOf(settings, mono ? 1 : 2);
  const percent = new Intl.NumberFormat(locale, { style: "percent" });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      job.current?.controller.abort();
      store.current.forEach((item) => release(item.result));
    };
  }, []);

  function commit(next: Item[]) {
    store.current = next;
    setItems(next);
  }

  function update(itemId: string, patch: Partial<Item>) {
    commit(store.current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  function settle(itemId: string, result: Converted | Failed) {
    const previous = store.current.find((item) => item.id === itemId)?.result;
    if (previous && previous !== result) release(previous);
    update(itemId, { result });
  }

  async function convert(item: Item, settings: Settings, key: string, signal: AbortSignal) {
    let { info, tagSize } = item;
    if (!info) {
      try {
        [info, tagSize] = await Promise.all([inspectMedia(item.file, { signal }), readTagSize(item.file)]);
      } catch (error) {
        if (!signal.aborted) update(item.id, { problem: problemOf(error) });
        return;
      }
      update(item.id, { info, tagSize });
    }
    const plan = planConversion(info, settings, tagSize);
    if (plan.action === "fail") {
      update(item.id, { problem: plan.problem });
      return;
    }
    if (plan.action === "keep") {
      settle(item.id, { key, blob: item.file, kept: true, copied: false });
      return;
    }
    try {
      const converted = await convertMedia(item.file, plan.recipe, {
        signal,
        onProgress: (value) => {
          if (!signal.aborted) setProgress({ id: item.id, value });
        },
      });
      if (signal.aborted || !store.current.some((other) => other.id === item.id)) {
        releaseMedia(converted.file);
        return;
      }
      settle(item.id, { key, blob: converted.file, kept: false, copied: plan.action === "copy" });
    } catch (error) {
      if (!signal.aborted) settle(item.id, { key, problem: problemOf(error) });
    }
  }

  async function drain() {
    running.current = true;
    try {
      while (alive.current) {
        const settings = chosen.current;
        const key = settingsKey(settings);
        const item = store.current.find((candidate) => !candidate.problem && candidate.result?.key !== key);
        if (!item) break;
        const controller = new AbortController();
        job.current = { id: item.id, key, controller };
        setProgress({ id: item.id, value: 0 });
        await convert(item, settings, key, controller.signal);
        job.current = null;
      }
    } finally {
      running.current = false;
      setProgress(null);
    }
  }

  function kick() {
    if (!running.current) void drain();
  }

  function add(files: File[]) {
    commit([...store.current, ...files.map((file) => ({ id: crypto.randomUUID(), file }))]);
    kick();
  }

  function remove(itemId: string) {
    const index = store.current.findIndex((item) => item.id === itemId);
    if (job.current?.id === itemId) job.current.controller.abort();
    release(store.current[index]?.result);
    commit(store.current.filter((item) => item.id !== itemId));
    requestAnimationFrame(() => {
      const buttons = root.current?.querySelectorAll<HTMLElement>("[data-remove]");
      const next = buttons?.length ? buttons[Math.min(index, buttons.length - 1)] : root.current?.querySelector("button");
      next?.focus();
    });
  }

  function choose(next: Settings) {
    chosen.current = next;
    setSettings(next);
    if (job.current && job.current.key !== settingsKey(next)) job.current.controller.abort();
    kick();
  }

  function problemText(problem: MediaProblem) {
    if (problem !== "browser") return mediaProblem(lang, problem, kind);
    return kind === "audio" ? t.unsupported : mediaProblem(lang, "audio-codec", kind);
  }

  function nameOf(item: Done) {
    return outputName(item.file.name, settings.target, item.result.kept ? "" : t.suffix);
  }

  const done = items.filter((item): item is Done => item.result?.key === key && "blob" in item.result);
  const busy = items.some((item) => !item.problem && item.result?.key !== key);
  const expected = items.filter((item) => !item.problem && !(item.result?.key === key && "problem" in item.result)).length;
  const blocked = items.some((item) => item.result?.key === key && "problem" in item.result && item.result.problem === "browser");
  const before = done.reduce((sum, item) => sum + item.file.size, 0);
  const after = done.reduce((sum, item) => sum + item.result.blob.size, 0);

  function meta(item: Item) {
    if (item.problem) return <span className="text-destructive">{problemText(item.problem)}</span>;
    const result = item.result?.key === key ? item.result : undefined;
    if (!result) {
      if (progress?.id !== item.id) return t.waiting;
      return (
        <span className="flex h-5 items-center gap-2.5">
          <Progress
            value={progress.value === null ? null : Math.round(progress.value * 100)}
            aria-label={t.converting(item.file.name)}
            className="w-full max-w-36 gap-0"
          />
          {progress.value !== null && <span>{percent.format(progress.value)}</span>}
        </span>
      );
    }
    if ("problem" in result) return <span className="text-destructive">{problemText(result.problem)}</span>;
    const note = result.kept ? t.kept(extensionLabel(settings.target)) : result.copied ? t.copied : null;
    const duration = item.info ? formatTime(item.info.duration, locale) : null;
    const size =
      result.kept || kind === "video"
        ? formatBytes(result.blob.size, locale)
        : `${formatBytes(item.file.size, locale)} → ${formatBytes(result.blob.size, locale)}`;
    return [note, duration, size].filter(Boolean).join(" · ");
  }

  async function downloadAll() {
    const files = done.map((item) => ({ name: nameOf(item), blob: item.result.blob }));
    if (files.length === 1) {
      saveBlob(files[0].blob, files[0].name);
      return;
    }
    saveBlob(await zipBlobs(files), t.zipName[kind]);
  }

  if (items.length === 0) {
    return (
      <div ref={root}>
        <FileDrop lang={lang} kind={kind} multiple onFiles={add} />
      </div>
    );
  }

  return (
    <div ref={root} className="grid gap-6">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <div className="grid gap-2">
          <span id={`${id}-format`} className="text-sm font-medium">
            {t.format}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-format`}
            value={settings.target}
            onValueChange={(target) => choose({ ...settings, target })}
            options={targets.map((target) => ({ value: target, label: extensionLabel(target) }))}
          />
        </div>
        {bitrate !== null && (
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-4 text-sm">
              <span id={`${id}-quality`} className="font-medium">
                {t.quality}
              </span>
              <span id={`${id}-bitrate`} className="text-muted-foreground tabular-nums">
                {formatNumber(bitrate / 1000, locale)} kbps
              </span>
            </div>
            <SegmentedControl
              aria-labelledby={`${id}-quality ${id}-bitrate`}
              value={settings.level}
              onValueChange={(level) => choose({ ...settings, level })}
              options={levels.map((level) => ({ value: level, label: t.levels[level] }))}
            />
          </div>
        )}
        <div className="ml-auto">
          <FileDrop lang={lang} kind={kind} multiple compact onFiles={add} />
        </div>
      </div>
      <FileList>
        {items.map((item) => {
          const result = item.result?.key === key && "blob" in item.result ? item.result : undefined;
          return (
            <FileRow
              key={item.id}
              icon={kind === "video" ? <FileVideoCameraIcon /> : <FileMusicIcon />}
              name={item.file.name}
              meta={meta(item)}
            >
              {result && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${t.download}: ${item.file.name}`}
                  onClick={() => saveBlob(result.blob, nameOf({ ...item, result }))}
                >
                  <DownloadIcon />
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon-sm"
                data-remove
                aria-label={`${t.remove}: ${item.file.name}`}
                onClick={() => remove(item.id)}
              >
                <XIcon />
              </Button>
            </FileRow>
          );
        })}
      </FileList>
      {blocked && (
        <p className="text-sm text-pretty text-muted-foreground">
          {kind === "audio" ? t.onlyWav : mediaProblem(lang, "browser", "audio")}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button size="lg" disabled={busy || done.length === 0} onClick={downloadAll}>
          <DownloadIcon />
          {expected > 1 ? t.downloadAll : t.download}
        </Button>
        <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
          {!busy && done.length > 0
            ? t.weight(
                done.length,
                kind === "video" ? formatBytes(after, locale) : `${formatBytes(before, locale)} → ${formatBytes(after, locale)}`,
              )
            : null}
        </p>
      </div>
      {!busy && done.length > 0 && (
        <ContinueWith
          files={() => done.map((item) => keepMedia(item.result.blob, nameOf(item)))}
        />
      )}
    </div>
  );
}
