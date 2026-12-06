import { DownloadIcon, XIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { CodecError } from "~/lib/codecs/client";
import { thumbnail, usePreviews } from "~/lib/codecs/thumbnail";
import { saveBlob, saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { decodeImage } from "~/lib/image";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { maxSide, parsePixels, resizeImage, type Target, targetKey } from "./logic";

type Mode = "percent" | "size";
type Resized = { blob: Blob; name: string; from: Size; to: Size; capped: boolean };
type Output = { key: string; resized?: Resized };
type Item = { id: string; file: File; preview?: string; source?: Size; unreadable?: boolean; output?: Output };
type Done = Item & { output: { key: string; resized: Resized } };

const texts = {
  es: {
    size: "Tamaño",
    byPercent: "Por porcentaje",
    bySize: "Por medidas",
    percent: "Porcentaje",
    width: "Ancho",
    height: "Alto",
    automatic: "Automático",
    keepRatio: "Mantener proporción",
    working: "Cambiando el tamaño…",
    unreadable: "No se pudo abrir esta imagen.",
    failed: "No se pudo cambiar el tamaño de esta imagen.",
    download: "Descargar",
    downloadAll: "Descargar todo",
    remove: "Quitar",
    needSize: "Escribe el ancho, el alto o los dos.",
    weight: (count: number, before: string, after: string) =>
      `${count === 1 ? "Peso" : "Peso total"}: ${before} → ${after}.`,
    capped: `Lo máximo son ${maxSide} px por lado.`,
    zipName: "imagenes-redimensionadas.zip",
  },
  pt: {
    size: "Tamanho",
    byPercent: "Por porcentagem",
    bySize: "Por medidas",
    percent: "Porcentagem",
    width: "Largura",
    height: "Altura",
    automatic: "Automático",
    keepRatio: "Manter proporção",
    working: "Redimensionando…",
    unreadable: "Não foi possível abrir esta imagem.",
    failed: "Não foi possível redimensionar esta imagem.",
    download: "Baixar",
    downloadAll: "Baixar tudo",
    remove: "Remover",
    needSize: "Digite a largura, a altura ou as duas.",
    weight: (count: number, before: string, after: string) =>
      `${count === 1 ? "Peso" : "Peso total"}: ${before} → ${after}.`,
    capped: `O máximo é ${maxSide} px por lado.`,
    zipName: "imagens-redimensionadas.zip",
  },
  en: {
    size: "Size",
    byPercent: "By percentage",
    bySize: "By dimensions",
    percent: "Percentage",
    width: "Width",
    height: "Height",
    automatic: "Auto",
    keepRatio: "Keep aspect ratio",
    working: "Resizing…",
    unreadable: "This image could not be opened.",
    failed: "This image could not be resized.",
    download: "Download",
    downloadAll: "Download all",
    remove: "Remove",
    needSize: "Type a width, a height or both.",
    weight: (count: number, before: string, after: string) =>
      `${count === 1 ? "File size" : "Total file size"}: ${before} → ${after}.`,
    capped: `The maximum is ${maxSide} px per side.`,
    zipName: "resized-images.zip",
  },
};

function dimensions(size: Size) {
  return `${size.width} × ${size.height}`;
}

function PixelField({
  id,
  label,
  placeholder,
  value,
  invalid,
  onChange,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          value={value}
          aria-invalid={invalid || undefined}
          onChange={(event) => onChange(event.target.value)}
          onFocus={(event) => event.target.select()}
          className="w-28 tabular-nums"
        />
        <span className="text-sm text-muted-foreground">px</span>
      </div>
    </div>
  );
}

export default function ImageResize({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const [items, setItems] = useState<Item[]>([]);
  const [mode, setMode] = useState<Mode>("percent");
  const [percent, setPercent] = useState(50);
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [keepRatio, setKeepRatio] = useState(true);
  const typedWidth = parsePixels(width, locale);
  const typedHeight = parsePixels(height, locale);
  const target: Target | null =
    mode === "percent"
      ? { mode, percent }
      : typedWidth.value === null && typedHeight.value === null
        ? null
        : { mode, width: typedWidth.value, height: typedHeight.value, keepRatio };
  const key = target && targetKey(target);
  const latest = useRef(items);
  const previews = usePreviews();

  useEffect(() => {
    latest.current = items;
  }, [items]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        for (const item of latest.current) {
          if (controller.signal.aborted) return;
          if (item.unreadable || (target ? item.output?.key === key : item.source)) continue;
          if (!target) {
            const bitmap = await decodeImage(item.file).catch(() => null);
            if (controller.signal.aborted) {
              bitmap?.close();
              return;
            }
            update(item.id, bitmap ? { source: { width: bitmap.width, height: bitmap.height } } : { unreadable: true });
            bitmap?.close();
            continue;
          }
          try {
            const resized = await resizeImage(item.file, target, controller.signal);
            if (controller.signal.aborted) return;
            update(item.id, { source: resized.from, output: { key: targetKey(target), resized } });
          } catch (error) {
            if (controller.signal.aborted) return;
            if (error instanceof CodecError && error.problem === "unreadable") update(item.id, { unreadable: true });
            else update(item.id, { output: { key: targetKey(target) } });
          }
        }
      },
      mode === "size" ? 400 : 150,
    );
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, items.length]);

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) =>
      current.map((item) => {
        if (item.id !== itemId) return item;
        const made = patch.output?.resized?.blob;
        if (!made || item.preview) return { ...item, ...patch };
        return { ...item, ...patch, preview: previews.track(made) };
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

  const done = items.filter((item): item is Done => item.output?.key === key && item.output.resized !== undefined);
  const before = done.reduce((sum, item) => sum + item.file.size, 0);
  const after = done.reduce((sum, item) => sum + item.output.resized.blob.size, 0);
  const capped = done.some((item) => item.output.resized.capped);
  const busy = items.some((item) => !item.unreadable && (key === null ? !item.source : item.output?.key !== key));

  function meta(item: Item) {
    const bytes = formatBytes(item.file.size, locale);
    if (item.unreadable) return <span className="text-destructive">{t.unreadable}</span>;
    if (key === null) return item.source ? `${dimensions(item.source)} · ${bytes}` : bytes;
    if (item.output?.key !== key) return t.working;
    const resized = item.output.resized;
    if (!resized) return <span className="text-destructive">{t.failed}</span>;
    return `${dimensions(resized.from)} → ${dimensions(resized.to)} · ${bytes} → ${formatBytes(resized.blob.size, locale)}`;
  }

  function downloadAll() {
    return saveFiles(done.map((item) => item.output.resized), t.zipName);
  }

  if (items.length === 0) return <FileDrop lang={lang} kind="image" multiple onFiles={add} />;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <div className="grid gap-2">
          <span id={`${id}-mode`} className="text-sm font-medium">
            {t.size}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-mode`}
            value={mode}
            onValueChange={setMode}
            options={[
              { value: "percent", label: t.byPercent },
              { value: "size", label: t.bySize },
            ]}
          />
        </div>
        {mode === "percent" ? (
          <div className="grid w-full max-w-64 gap-2">
            <div className="flex items-center justify-between text-sm">
              <span id={`${id}-percent`} className="font-medium">
                {t.percent}
              </span>
              <span className="text-muted-foreground tabular-nums">{percent} %</span>
            </div>
            <Slider
              aria-labelledby={`${id}-percent`}
              min={10}
              max={100}
              step={5}
              value={[percent]}
              onValueChange={(value) => setPercent(Array.isArray(value) ? value[0] : value)}
              className="flex h-9.5 items-center"
            />
          </div>
        ) : (
          <>
            <div className="flex items-end gap-3">
              <PixelField
                id={`${id}-width`}
                label={t.width}
                placeholder={t.automatic}
                value={width}
                invalid={typedWidth.invalid}
                onChange={setWidth}
              />
              <PixelField
                id={`${id}-height`}
                label={t.height}
                placeholder={t.automatic}
                value={height}
                invalid={typedHeight.invalid}
                onChange={setHeight}
              />
            </div>
            <Label className="flex h-10 w-fit items-center gap-2 font-normal">
              <Checkbox checked={keepRatio} onCheckedChange={(checked) => setKeepRatio(checked === true)} />
              {t.keepRatio}
            </Label>
          </>
        )}
        <div className="ml-auto">
          <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
        </div>
      </div>
      <FileList>
        {items.map((item) => {
          const resized = item.output?.key === key ? item.output.resized : undefined;
          return (
            <FileRow key={item.id} {...thumbnail(item.preview, item.unreadable)} name={item.file.name} meta={meta(item)}>
              {resized && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${t.download}: ${item.file.name}`}
                  onClick={() => saveBlob(resized.blob, resized.name)}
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
          {key === null
            ? t.needSize
            : !busy && done.length > 0
              ? `${t.weight(done.length, formatBytes(before, locale), formatBytes(after, locale))}${capped ? ` ${t.capped}` : ""}`
              : null}
        </p>
      </div>
      {!busy && done.length > 0 && (
        <ContinueWith
          files={() =>
            done.map(({ output: { resized } }) => new File([resized.blob], resized.name, { type: resized.blob.type }))
          }
        />
      )}
    </div>
  );
}
