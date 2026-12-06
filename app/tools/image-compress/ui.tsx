import { DownloadIcon, XIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { CodecError } from "~/lib/codecs/client";
import { thumbnail, usePreviews } from "~/lib/codecs/thumbnail";
import type { Encoding } from "~/lib/codecs/types";
import { saveBlob, saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { compressedName, compressImage, type Output, savedPercent } from "./logic";

type Problem = "unreadable" | "failed";
type Result = { key: string; blob: Blob; format: Encoding; kept: boolean };
type Item = { id: string; file: File; preview?: string; result?: Result; problem?: Problem };
type Done = Item & { result: Result };

const texts = {
  es: {
    format: "Formato",
    original: "Original",
    quality: "Calidad",
    working: "Comprimiendo…",
    optimized: "Ya estaba optimizada",
    unreadable: "No se pudo abrir esta imagen.",
    failed: "No se pudo comprimir esta imagen.",
    download: "Descargar",
    downloadAll: "Descargar todo",
    remove: "Quitar",
    saved: (size: string, percent: number) => `Ahorras ${size} (${percent} %).`,
    nothingSaved: "No se pudo reducir más.",
    zipName: "imagenes-comprimidas.zip",
  },
  pt: {
    format: "Formato",
    original: "Original",
    quality: "Qualidade",
    working: "Comprimindo…",
    optimized: "Já estava otimizada",
    unreadable: "Não foi possível abrir esta imagem.",
    failed: "Não foi possível comprimir esta imagem.",
    download: "Baixar",
    downloadAll: "Baixar tudo",
    remove: "Remover",
    saved: (size: string, percent: number) => `Você economiza ${size} (${percent}%).`,
    nothingSaved: "Não foi possível reduzir mais.",
    zipName: "imagens-comprimidas.zip",
  },
  en: {
    format: "Format",
    original: "Original",
    quality: "Quality",
    working: "Compressing…",
    optimized: "Already optimized",
    unreadable: "This image could not be opened.",
    failed: "This image could not be compressed.",
    download: "Download",
    downloadAll: "Download all",
    remove: "Remove",
    saved: (size: string, percent: number) => `You save ${size} (${percent}%).`,
    nothingSaved: "It could not be made any smaller.",
    zipName: "compressed-images.zip",
  },
};

export default function ImageCompress({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [output, setOutput] = useState<Output>("original");
  const [quality, setQuality] = useState(75);
  const key = `${output}:${quality}`;
  const latest = useRef(items);
  const previews = usePreviews();

  useEffect(() => {
    latest.current = items;
  }, [items]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      for (const item of latest.current) {
        if (controller.signal.aborted) return;
        if (item.problem === "unreadable" || item.result?.key === key) continue;
        try {
          const result = await compressImage(item.file, output, quality, controller.signal);
          if (controller.signal.aborted) return;
          update(item.id, { result: { key, ...result }, problem: undefined });
        } catch (error) {
          if (controller.signal.aborted) return;
          update(item.id, { problem: error instanceof CodecError && error.problem === "unreadable" ? "unreadable" : "failed" });
        }
      }
    }, 150);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, output, quality, items.length]);

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) =>
      current.map((item) => {
        if (item.id !== itemId) return item;
        if (!patch.result || item.preview) return { ...item, ...patch };
        return { ...item, ...patch, preview: previews.track(patch.result.blob) };
      }),
    );
  }

  function add(files: File[]) {
    const added = files.map((file) => ({ id: crypto.randomUUID(), file, preview: previews.direct(file) }));
    setItems((current) => [...current, ...added]);
  }

  function remove(item: Item) {
    previews.release(item.preview);
    setItems((current) => current.filter((other) => other.id !== item.id));
  }

  function name(item: Done) {
    return compressedName(item.file.name, item.result.format, lang);
  }

  const done = items.filter((item): item is Done => item.result?.key === key && !item.problem);
  const before = done.reduce((sum, item) => sum + item.file.size, 0);
  const after = done.reduce((sum, item) => sum + item.result.blob.size, 0);
  const busy = items.some((item) => !item.problem && item.result?.key !== key);

  function meta(item: Item) {
    if (item.problem) return <span className="text-destructive">{t[item.problem]}</span>;
    if (item.result?.key !== key) return t.working;
    const { blob, kept } = item.result;
    if (kept) return `${t.optimized} · ${formatBytes(blob.size, locale)}`;
    const percent = savedPercent(item.file.size, blob.size);
    return `${formatBytes(item.file.size, locale)} → ${formatBytes(blob.size, locale)}${percent > 0 ? ` · −${percent} %` : ""}`;
  }

  function downloadAll() {
    return saveFiles(done.map((item) => ({ name: name(item), blob: item.result.blob })), t.zipName);
  }

  if (items.length === 0) return <FileDrop lang={lang} kind="image" multiple onFiles={add} />;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <div className="grid gap-2">
          <span id={`${id}-format`} className="text-sm font-medium">
            {t.format}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-format`}
            value={output}
            onValueChange={setOutput}
            options={[
              { value: "original", label: t.original },
              { value: "jpeg", label: "JPG" },
              { value: "webp", label: "WebP" },
            ]}
          />
        </div>
        <div className="grid w-full max-w-64 gap-2">
          <div className="flex items-center justify-between text-sm">
            <span id={`${id}-quality`} className="font-medium">
              {t.quality}
            </span>
            <span className="text-muted-foreground tabular-nums">{quality} %</span>
          </div>
          <Slider
            aria-labelledby={`${id}-quality`}
            min={10}
            max={100}
            step={5}
            value={[quality]}
            onValueChange={(value) => setQuality(Array.isArray(value) ? value[0] : value)}
            className="flex h-9.5 items-center"
          />
        </div>
        <div className="ml-auto">
          <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
        </div>
      </div>
      <FileList>
        {items.map((item) => {
          const result = item.result?.key === key && !item.problem ? item.result : undefined;
          return (
            <FileRow
              key={item.id}
              {...thumbnail(item.preview, item.problem === "unreadable")}
              name={item.file.name}
              meta={meta(item)}
            >
              {result && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${t.download}: ${item.file.name}`}
                  onClick={() => saveBlob(result.blob, name({ ...item, result }))}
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
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button size="lg" disabled={busy || done.length === 0} onClick={downloadAll}>
          <DownloadIcon />
          {done.length > 1 ? t.downloadAll : t.download}
        </Button>
        {!busy && done.length > 0 && (
          <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
            {after < before ? t.saved(formatBytes(before - after, locale), savedPercent(before, after)) : t.nothingSaved}
          </p>
        )}
      </div>
      {!busy && done.length > 0 && (
        <ContinueWith files={() => done.map((item) => new File([item.result.blob], name(item), { type: item.result.blob.type }))} />
      )}
    </div>
  );
}
