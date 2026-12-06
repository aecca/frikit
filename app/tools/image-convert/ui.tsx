import { DownloadIcon, EyeIcon, XIcon } from "lucide-react";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { ImageGallery, type GalleryItem } from "~/components/image-gallery";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Slider } from "~/components/ui/slider";
import { useMessages } from "~/i18n/context";
import { CodecError } from "~/lib/codecs/client";
import { thumbnail, usePreviews } from "~/lib/codecs/thumbnail";
import { type Encoding, encodings, formatLabel } from "~/lib/codecs/types";
import { saveBlob, saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { convertImage, targets } from "./logic";

type Converted = { blob: Blob; name: string; kept: boolean; flattened: boolean };
type Output = { key: string; converted?: Converted };
type Item = { id: string; file: File; preview?: string; unreadable?: boolean; output?: Output };
type Done = Item & { output: { key: string; converted: Converted } };

export default function ImageConvert({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const t = messages.tools["image-convert"].ui;
  const galleryText = messages.components.gallery;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [target, setTarget] = useState<Encoding>("jpeg");
  const [quality, setQuality] = useState(90);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const lossy = encodings[target].lossy;
  const key = lossy ? `${target}:${quality}` : target;
  const previews = usePreviews();

  const convert = useEffectEvent(async (signal: AbortSignal) => {
    for (const item of items) {
      if (signal.aborted) return;
      if (item.unreadable || item.output?.key === key) continue;
      try {
        const converted = await convertImage(item.file, target, quality, signal);
        if (signal.aborted) return;
        update(item.id, { output: { key, converted }, preview: item.preview ?? previews.track(converted.blob) });
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof CodecError && error.problem === "unreadable") update(item.id, { unreadable: true });
        else update(item.id, { output: { key } });
      }
    }
  });

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => convert(controller.signal), 150);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, items.length]);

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
  const previewable = items.filter((item) => !item.unreadable && ((item.output?.key === key && item.output.converted) || item.preview !== undefined));
  const previewIndex = previewId ? previewable.findIndex((item) => item.id === previewId) : -1;
  const activeItem = previewIndex >= 0 ? previewable[previewIndex] : undefined;
  const activeConverted = activeItem?.output?.key === key ? activeItem.output.converted : undefined;
  const activeUrl = useObjectUrl(activeConverted?.blob ?? null);

  function summaryText(item: Item) {
    if (item.output?.key !== key || !item.output.converted) return undefined;
    const { converted } = item.output;
    const to = encodings[target].label;
    if (converted.kept) return `${t.already(to)} · ${formatBytes(item.file.size, locale)}`;
    const from = formatLabel(item.file);
    return `${from ? `${from} → ` : ""}${to} · ${formatBytes(item.file.size, locale)} → ${formatBytes(converted.blob.size, locale)}`;
  }

  function meta(item: Item) {
    if (item.unreadable) return <span className="text-destructive">{t.unreadable}</span>;
    if (item.output?.key !== key) return t.working;
    if (!item.output.converted) return <span className="text-destructive">{t.failed}</span>;
    return summaryText(item);
  }

  function downloadAll() {
    return saveFiles(done.map((item) => item.output.converted), t.zipName);
  }

  const galleryItems: GalleryItem[] = previewable.map((item) => {
    const converted = item.output?.key === key ? item.output.converted : undefined;
    return {
      id: item.id,
      title: converted?.name ?? item.file.name,
      src: item.id === activeItem?.id ? (activeUrl ?? item.preview) : item.preview,
      thumbnail: item.preview,
      meta: summaryText(item),
      onDownload: converted ? () => saveBlob(converted.blob, converted.name) : undefined,
    };
  });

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
          const canPreview = !item.unreadable && (converted !== undefined || item.preview !== undefined);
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
      <ImageGallery
        items={galleryItems}
        index={previewIndex >= 0 ? previewIndex : null}
        onIndexChange={(next) => setPreviewId(next === null ? null : (previewable[next]?.id ?? null))}
      />
    </div>
  );
}
