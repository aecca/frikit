import { DownloadIcon, EyeIcon, XIcon } from "lucide-react";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { ImageGallery, type GalleryItem } from "~/components/image-gallery";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { useMessages } from "~/i18n/context";
import { CodecError } from "~/lib/codecs/client";
import { thumbnail, usePreviews } from "~/lib/codecs/thumbnail";
import { saveBlob, saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { decodeImage } from "~/lib/image";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { maxSide, parsePixels, resizeImage, type Target, targetKey } from "./logic";

type Mode = "percent" | "size";
type Resized = { blob: Blob; name: string; from: Size; to: Size; capped: boolean };
type Output = { key: string; resized?: Resized };
type Item = { id: string; file: File; preview?: string; source?: Size; unreadable?: boolean; output?: Output };
type Done = Item & { output: { key: string; resized: Resized } };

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
  const messages = useMessages();
  const t = messages.tools["image-resize"].ui;
  const galleryText = messages.components.gallery;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [items, setItems] = useState<Item[]>([]);
  const [mode, setMode] = useState<Mode>("percent");
  const [percent, setPercent] = useState(50);
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [keepRatio, setKeepRatio] = useState(true);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const typedWidth = parsePixels(width, locale);
  const typedHeight = parsePixels(height, locale);
  const target: Target | null =
    mode === "percent"
      ? { mode, percent }
      : typedWidth.value === null && typedHeight.value === null
        ? null
        : { mode, width: typedWidth.value, height: typedHeight.value, keepRatio };
  const key = target && targetKey(target);
  const delay = mode === "size" ? 400 : 150;
  const previews = usePreviews();

  const resize = useEffectEvent(async (signal: AbortSignal) => {
    for (const item of items) {
      if (signal.aborted) return;
      if (item.unreadable || (target ? item.output?.key === key : item.source)) continue;
      if (!target) {
        const bitmap = await decodeImage(item.file).catch(() => null);
        const source = bitmap && { width: bitmap.width, height: bitmap.height };
        bitmap?.close();
        if (signal.aborted) return;
        update(item.id, source ? { source } : { unreadable: true });
        continue;
      }
      try {
        const resized = await resizeImage(item.file, target, signal);
        if (signal.aborted) return;
        update(item.id, {
          source: resized.from,
          output: { key: targetKey(target), resized },
          preview: item.preview ?? previews.track(resized.blob),
        });
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof CodecError && error.problem === "unreadable") update(item.id, { unreadable: true });
        else update(item.id, { output: { key: targetKey(target) } });
      }
    }
  });

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => resize(controller.signal), delay);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, delay, items.length]);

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

  const done = items.filter((item): item is Done => item.output?.key === key && item.output.resized !== undefined);
  const before = done.reduce((sum, item) => sum + item.file.size, 0);
  const after = done.reduce((sum, item) => sum + item.output.resized.blob.size, 0);
  const capped = done.some((item) => item.output.resized.capped);
  const busy = items.some((item) => !item.unreadable && (key === null ? !item.source : item.output?.key !== key));
  const previewable = items.filter((item) => !item.unreadable && ((item.output?.key === key && item.output.resized) || item.preview !== undefined));
  const previewIndex = previewId ? previewable.findIndex((item) => item.id === previewId) : -1;
  const activeItem = previewIndex >= 0 ? previewable[previewIndex] : undefined;
  const activeResized = activeItem?.output?.key === key ? activeItem.output.resized : undefined;
  const activeUrl = useObjectUrl(activeResized?.blob ?? null);

  function summaryText(item: Item) {
    const bytes = formatBytes(item.file.size, locale);
    if (key === null) return item.source ? `${dimensions(item.source)} · ${bytes}` : bytes;
    if (item.output?.key !== key || !item.output.resized) return undefined;
    const resized = item.output.resized;
    return `${dimensions(resized.from)} → ${dimensions(resized.to)} · ${bytes} → ${formatBytes(resized.blob.size, locale)}`;
  }

  function meta(item: Item) {
    if (item.unreadable) return <span className="text-destructive">{t.unreadable}</span>;
    if (key === null) return summaryText(item);
    if (item.output?.key !== key) return t.working;
    if (!item.output.resized) return <span className="text-destructive">{t.failed}</span>;
    return summaryText(item);
  }

  function downloadAll() {
    return saveFiles(done.map((item) => item.output.resized), t.zipName);
  }

  const galleryItems: GalleryItem[] = previewable.map((item) => {
    const resized = item.output?.key === key ? item.output.resized : undefined;
    return {
      id: item.id,
      title: resized?.name ?? item.file.name,
      src: item.id === activeItem?.id ? (activeUrl ?? item.preview) : item.preview,
      thumbnail: item.preview,
      meta: summaryText(item),
      onDownload: resized ? () => saveBlob(resized.blob, resized.name) : undefined,
    };
  });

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
          const canPreview = !item.unreadable && (resized !== undefined || item.preview !== undefined);
          return (
            <FileRow
              key={item.id}
              {...thumbnail(item.preview, item.unreadable)}
              previewLabel={`${galleryText.preview}: ${item.file.name}`}
              onPreview={canPreview ? () => setPreviewId(item.id) : undefined}
              name={item.file.name}
              meta={meta(item)}
            >
              {canPreview && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${galleryText.preview}: ${item.file.name}`}
                  onClick={() => setPreviewId(item.id)}
                >
                  <EyeIcon />
                </Button>
              )}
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
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button size="lg" disabled={busy || done.length === 0} onClick={downloadAll}>
          <DownloadIcon />
          {done.length > 1 ? t.downloadAll : t.download}
        </Button>
        {previewable.length > 0 && (
          <Button variant="outline" size="lg" onClick={() => setPreviewId(previewable[0].id)}>
            <EyeIcon />
            {previewable.length > 1 ? galleryText.open : galleryText.preview}
          </Button>
        )}
        <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
          {key === null
            ? t.needSize
            : !busy && done.length > 0
              ? `${t.weight(done.length, formatBytes(before, locale), formatBytes(after, locale))}${capped ? ` ${t.capped(maxSide)}` : ""}`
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
      <ImageGallery
        items={galleryItems}
        index={previewIndex >= 0 ? previewIndex : null}
        onIndexChange={(next) => setPreviewId(next === null ? null : (previewable[next]?.id ?? null))}
      />
    </div>
  );
}
