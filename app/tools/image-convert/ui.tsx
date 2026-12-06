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
import { type Encoding, encodings, formatLabel } from "~/lib/codecs/types";
import { saveBlob, saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { convertImage, targets } from "./logic";

type Converted = { blob: Blob; name: string; kept: boolean; flattened: boolean };
type Output = { key: string; converted?: Converted };
type Item = { id: string; file: File; preview?: string; unreadable?: boolean; output?: Output };
type Done = Item & { output: { key: string; converted: Converted } };

const texts = {
  es: {
    convertTo: "Convertir a",
    quality: "Calidad",
    working: "Convirtiendo…",
    already: (format: string) => `Ya estaba en ${format}`,
    unreadable: "No se pudo abrir esta imagen.",
    failed: "No se pudo convertir esta imagen.",
    download: "Descargar",
    downloadAll: "Descargar todo",
    remove: "Quitar",
    weight: (count: number, before: string, after: string) =>
      `${count === 1 ? "Peso" : "Peso total"}: ${before} → ${after}.`,
    flattened: (count: number, total: number) =>
      total === 1
        ? "JPG no admite transparencia: el fondo quedó blanco."
        : count === 1
          ? "JPG no admite transparencia: el fondo de una imagen quedó blanco."
          : `JPG no admite transparencia: el fondo de ${count} imágenes quedó blanco.`,
    zipName: "imagenes-convertidas.zip",
  },
  pt: {
    convertTo: "Converter para",
    quality: "Qualidade",
    working: "Convertendo…",
    already: (format: string) => `Já estava em ${format}`,
    unreadable: "Não foi possível abrir esta imagem.",
    failed: "Não foi possível converter esta imagem.",
    download: "Baixar",
    downloadAll: "Baixar tudo",
    remove: "Remover",
    weight: (count: number, before: string, after: string) =>
      `${count === 1 ? "Peso" : "Peso total"}: ${before} → ${after}.`,
    flattened: (count: number, total: number) =>
      total === 1
        ? "JPG não aceita transparência: o fundo ficou branco."
        : count === 1
          ? "JPG não aceita transparência: o fundo de uma imagem ficou branco."
          : `JPG não aceita transparência: o fundo de ${count} imagens ficou branco.`,
    zipName: "imagens-convertidas.zip",
  },
  en: {
    convertTo: "Convert to",
    quality: "Quality",
    working: "Converting…",
    already: (format: string) => `Already ${format}`,
    unreadable: "This image could not be opened.",
    failed: "This image could not be converted.",
    download: "Download",
    downloadAll: "Download all",
    remove: "Remove",
    weight: (count: number, before: string, after: string) =>
      `${count === 1 ? "File size" : "Total file size"}: ${before} → ${after}.`,
    flattened: (count: number, total: number) =>
      total === 1
        ? "JPG has no transparency, so the background is now white."
        : count === 1
          ? "JPG has no transparency, so one image now has a white background."
          : `JPG has no transparency, so ${count} images now have a white background.`,
    zipName: "converted-images.zip",
  },
};

export default function ImageConvert({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [target, setTarget] = useState<Encoding>("jpeg");
  const [quality, setQuality] = useState(90);
  const lossy = encodings[target].lossy;
  const key = lossy ? `${target}:${quality}` : target;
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
        if (item.unreadable || item.output?.key === key) continue;
        try {
          const converted = await convertImage(item.file, target, quality, controller.signal);
          if (controller.signal.aborted) return;
          update(item.id, { output: { key, converted }, preview: item.preview ?? previews.track(converted.blob) });
        } catch (error) {
          if (controller.signal.aborted) return;
          if (error instanceof CodecError && error.problem === "unreadable") update(item.id, { unreadable: true });
          else update(item.id, { output: { key } });
        }
      }
    }, 150);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, target, quality, items.length]);

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  function add(files: File[]) {
    const added = files.map((file) => ({ id: crypto.randomUUID(), file, preview: previews.direct(file) }));
    setItems((current) => [...current, ...added]);
  }

  function remove(item: Item) {
    previews.release(item.preview);
    setItems((current) => current.filter((other) => other.id !== item.id));
  }

  const done = items.filter((item): item is Done => item.output?.key === key && item.output.converted !== undefined);
  const before = done.reduce((sum, item) => sum + item.file.size, 0);
  const after = done.reduce((sum, item) => sum + item.output.converted.blob.size, 0);
  const flattened = done.filter((item) => item.output.converted.flattened).length;
  const busy = items.some((item) => !item.unreadable && item.output?.key !== key);

  function meta(item: Item) {
    if (item.unreadable) return <span className="text-destructive">{t.unreadable}</span>;
    if (item.output?.key !== key) return t.working;
    const { converted } = item.output;
    if (!converted) return <span className="text-destructive">{t.failed}</span>;
    const to = encodings[target].label;
    if (converted.kept) return `${t.already(to)} · ${formatBytes(item.file.size, locale)}`;
    const from = formatLabel(item.file);
    return `${from ? `${from} → ` : ""}${to} · ${formatBytes(item.file.size, locale)} → ${formatBytes(converted.blob.size, locale)}`;
  }

  function downloadAll() {
    return saveFiles(done.map((item) => item.output.converted), t.zipName);
  }

  if (items.length === 0) return <FileDrop lang={lang} kind="image" multiple onFiles={add} />;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <div className="grid gap-2">
          <span id={`${id}-format`} className="text-sm font-medium">
            {t.convertTo}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-format`}
            value={target}
            onValueChange={setTarget}
            options={targets.map((format) => ({ value: format, label: encodings[format].label }))}
          />
        </div>
        {lossy && (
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
        )}
        <div className="ml-auto">
          <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
        </div>
      </div>
      <FileList>
        {items.map((item) => {
          const converted = item.output?.key === key ? item.output.converted : undefined;
          return (
            <FileRow key={item.id} {...thumbnail(item.preview, item.unreadable)} name={item.file.name} meta={meta(item)}>
              {converted && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${t.download}: ${item.file.name}`}
                  onClick={() => saveBlob(converted.blob, converted.name)}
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
        <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
          {!busy && done.length > 0
            ? `${t.weight(done.length, formatBytes(before, locale), formatBytes(after, locale))}${flattened > 0 ? ` ${t.flattened(flattened, done.length)}` : ""}`
            : null}
        </p>
      </div>
      {!busy && done.length > 0 && (
        <ContinueWith
          files={() =>
            done.map(({ output: { converted } }) => new File([converted.blob], converted.name, { type: converted.blob.type }))
          }
        />
      )}
    </div>
  );
}
