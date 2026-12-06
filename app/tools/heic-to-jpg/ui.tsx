import { DownloadIcon, EyeIcon, XIcon } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { ImageGallery, type GalleryItem } from "~/components/image-gallery";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";
import { CodecError } from "~/lib/codecs/client";
import { thumbnail, usePreviews } from "~/lib/codecs/thumbnail";
import { formatLabel } from "~/lib/codecs/types";
import { saveBlob, saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { toJpg } from "./logic";

type Problem = "unreadable" | "failed";
type Converted = { blob: Blob; name: string; kept: boolean };
type Item = { id: string; file: File; preview?: string; converted?: Converted; problem?: Problem };
type Done = Item & { converted: Converted };

export default function HeicToJpg({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const t = messages.tools["heic-to-jpg"].ui;
  const galleryText = messages.components.gallery;
  const locale = useNumberLocale(lang);
  const [items, setItems] = useState<Item[]>([]);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const previews = usePreviews();

  const convert = useEffectEvent(async (signal: AbortSignal) => {
    for (const item of items) {
      if (signal.aborted) return;
      if (item.problem || item.converted) continue;
      try {
        const converted = await toJpg(item.file, signal);
        if (signal.aborted) return;
        update(item.id, { converted, preview: item.preview ?? previews.track(converted.blob) });
      } catch (error) {
        if (signal.aborted) return;
        update(item.id, { problem: error instanceof CodecError && error.problem === "unreadable" ? "unreadable" : "failed" });
      }
    }
  });

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => convert(controller.signal), 100);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [items.length]);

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

  const done = items.filter((item): item is Done => item.converted !== undefined);
  const busy = items.some((item) => !item.problem && !item.converted);
  const previewable = items.filter((item) => item.converted !== undefined || item.preview !== undefined);
  const previewIndex = previewId ? previewable.findIndex((item) => item.id === previewId) : -1;
  const activeItem = previewIndex >= 0 ? previewable[previewIndex] : undefined;
  const activeUrl = useObjectUrl(activeItem?.converted?.blob ?? null);

  function summaryText(item: Item) {
    if (!item.converted) return undefined;
    const from = formatBytes(item.file.size, locale);
    if (item.converted.kept) return `${t.already} · ${from}`;
    return `${formatLabel(item.file)} → JPG · ${from} → ${formatBytes(item.converted.blob.size, locale)}`;
  }

  function meta(item: Item) {
    if (item.problem) return <span className="text-destructive">{t[item.problem]}</span>;
    if (!item.converted) return t.working;
    return summaryText(item);
  }

  function downloadAll() {
    return saveFiles(done.map((item) => item.converted), t.zipName);
  }

  const galleryItems: GalleryItem[] = previewable.map((item) => ({
    id: item.id,
    title: item.converted?.name ?? item.file.name,
    src: item.id === activeItem?.id ? (activeUrl ?? item.preview) : item.preview,
    thumbnail: item.preview,
    meta: summaryText(item),
    onDownload: item.converted ? () => saveBlob(item.converted!.blob, item.converted!.name) : undefined,
  }));

  if (items.length === 0) return <FileDrop lang={lang} kind="image" multiple onFiles={add} />;

  return (
    <div className="grid gap-6">
      <div className="flex justify-end">
        <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
      </div>
      <FileList>
        {items.map((item) => {
          const converted = item.converted;
          const canPreview = converted !== undefined || item.preview !== undefined;
          return (
            <FileRow
              key={item.id}
              {...thumbnail(item.preview, item.problem === "unreadable")}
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
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {!busy && done.length > 0 ? t.ready(done.length) : null}
        </p>
      </div>
      {!busy && done.length > 0 && (
        <ContinueWith
          files={() => done.map(({ converted }) => new File([converted.blob], converted.name, { type: "image/jpeg" }))}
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
