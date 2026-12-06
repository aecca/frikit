import { DownloadIcon, EyeIcon } from "lucide-react";
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { ImageGallery, type GalleryItem } from "~/components/image-gallery";
import {
  PageButton,
  PageCell,
  PageGrid,
  PageThumbnail,
  PdfHeader,
  type PdfPages,
  usePdfPages,
} from "~/components/pdf-pages";
import { Button } from "~/components/ui/button";
import { Progress, ProgressLabel } from "~/components/ui/progress";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { saveBlob } from "~/lib/download";
import { formatBytes, zipFiles } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { imageName, type PageFormat, pageImage, type PageQuality, zipName } from "./logic";

type Texts = Messages["tools"]["pdf-to-images"]["ui"];
type Source = { id: string; file: File };
type EditorProps = { lang: Lang; file: File; onFiles: (files: File[]) => void };
type RenderedPage = { blob: Blob; url: string };

export default function PdfToImages({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<Source | null>(null);

  function open(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  if (!source) return <FileDrop lang={lang} kind="pdf" onFiles={open} />;
  return <Editor key={source.id} lang={lang} file={source.file} onFiles={open} />;
}

function Editor({ lang, file, onFiles }: EditorProps) {
  const messages = useMessages();
  const t = messages.tools["pdf-to-images"].ui;
  const state = usePdfPages(file);

  if (state.status === "ready") return <Converter lang={lang} file={file} onFiles={onFiles} pages={state.pages} />;
  return (
    <PdfHeader
      lang={lang}
      file={file}
      onFiles={onFiles}
      meta={
        state.status === "loading" ? t.reading : <span className="text-destructive">{messages.pdfProblems[state.problem]}</span>
      }
    />
  );
}

function Converter({ lang, file, onFiles, pages }: EditorProps & { pages: PdfPages }) {
  const messages = useMessages();
  const t = messages.tools["pdf-to-images"].ui;
  const galleryText = messages.components.gallery;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [format, setFormat] = useState<PageFormat>("jpeg");
  const [quality, setQuality] = useState<PageQuality>("normal");
  const [progress, setProgress] = useState<{ page: number; total: number } | null>(null);
  const [done, setDone] = useState<{ count: number; size: number; files: File[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [cache, setCache] = useState<Record<string, RenderedPage>>({});
  const cacheRef = useRef<Record<string, RenderedPage>>({});
  const run = useRef(0);
  const count = pages.sizes.length;

  useEffect(() => {
    const current = run;
    const urls = cacheRef;
    return () => {
      current.current += 1;
      for (const entry of Object.values(urls.current)) URL.revokeObjectURL(entry.url);
      urls.current = {};
    };
  }, []);

  const clearCache = useCallback(() => {
    for (const entry of Object.values(cacheRef.current)) URL.revokeObjectURL(entry.url);
    cacheRef.current = {};
    setCache({});
  }, []);

  const storeRendered = useCallback((key: string, blob: Blob) => {
    const existing = cacheRef.current[key];
    if (existing) return existing;
    const entry: RenderedPage = { blob, url: URL.createObjectURL(blob) };
    cacheRef.current = { ...cacheRef.current, [key]: entry };
    setCache(cacheRef.current);
    return entry;
  }, []);

  useEffect(() => {
    if (previewIndex === null) return;
    const page = previewIndex + 1;
    const key = `${format}:${quality}:${page}`;
    if (cacheRef.current[key]) return;
    let cancelled = false;
    pageImage(pages.document, page, pages.sizes[previewIndex], format, quality)
      .then((blob) => {
        if (!cancelled) storeRendered(key, blob);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [previewIndex, format, quality, pages, storeRendered]);

  function restart() {
    run.current += 1;
    setProgress(null);
    setDone(null);
    setFailed(false);
    clearCache();
  }

  const downloadPage = useCallback(
    async (page: number) => {
      setFailed(false);
      try {
        const key = `${format}:${quality}:${page}`;
        const cached = cacheRef.current[key];
        const blob = cached ? cached.blob : storeRendered(key, await pageImage(pages.document, page, pages.sizes[page - 1], format, quality)).blob;
        saveBlob(blob, imageName(file.name, page, count, format));
      } catch {
        setFailed(true);
      }
    },
    [pages, file.name, count, format, quality, storeRendered],
  );

  async function downloadAll() {
    run.current += 1;
    const ticket = run.current;
    setDone(null);
    setFailed(false);
    const images: { name: string; blob: Blob }[] = [];
    try {
      for (let page = 1; page <= count; page += 1) {
        setProgress({ page, total: count });
        const key = `${format}:${quality}:${page}`;
        const cached = cacheRef.current[key];
        const blob = cached ? cached.blob : await pageImage(pages.document, page, pages.sizes[page - 1], format, quality);
        if (run.current !== ticket) return;
        if (!cached) storeRendered(key, blob);
        images.push({ name: imageName(file.name, page, count, format), blob });
      }
      const result =
        images.length === 1
          ? images[0].blob
          : zipFiles(
              await Promise.all(
                images.map(async (image) => ({ name: image.name, data: new Uint8Array(await image.blob.arrayBuffer()) })),
              ),
            );
      if (run.current !== ticket) return;
      saveBlob(result, images.length === 1 ? images[0].name : zipName(file.name));
      const files = images.map((image) => new File([image.blob], image.name, { type: image.blob.type }));
      setDone({ count: images.length, size: result.size, files });
    } catch {
      if (run.current === ticket) setFailed(true);
    } finally {
      if (run.current === ticket) setProgress(null);
    }
  }

  const formatLabel = format === "jpeg" ? "JPG" : "PNG";
  const qualityLabel = quality === "high" ? t.high : t.normal;

  const galleryItems = useMemo<GalleryItem[]>(
    () =>
      pages.sizes.map((_, index) => {
        const page = index + 1;
        const rendered = cache[`${format}:${quality}:${page}`];
        return {
          id: `page-${page}`,
          title: imageName(file.name, page, count, format),
          src: rendered?.url,
          loading: previewIndex === index && !rendered,
          meta: `${formatLabel} · ${qualityLabel}${rendered ? ` · ${formatBytes(rendered.blob.size, locale)}` : ""}`,
          onDownload: () => downloadPage(page),
        };
      }),
    [pages.sizes, cache, format, quality, file.name, count, previewIndex, formatLabel, qualityLabel, locale, downloadPage],
  );

  const openPreview = useCallback((index: number) => setPreviewIndex(index), []);

  return (
    <div className="grid gap-6">
      <PdfHeader lang={lang} file={file} onFiles={onFiles} meta={`${t.pages(count)} · ${formatBytes(file.size, locale)}`} />
      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <div className="grid gap-2">
          <span id={`${id}-format`} className="text-sm font-medium">
            {t.format}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-format`}
            value={format}
            onValueChange={(value) => {
              restart();
              setFormat(value);
            }}
            options={[
              { value: "jpeg", label: "JPG" },
              { value: "png", label: "PNG" },
            ]}
          />
        </div>
        <div className="grid gap-2">
          <span id={`${id}-quality`} className="text-sm font-medium">
            {t.quality}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-quality`}
            value={quality}
            onValueChange={(value) => {
              restart();
              setQuality(value);
            }}
            options={[
              { value: "normal", label: t.normal },
              { value: "high", label: t.high },
            ]}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button size="lg" onClick={downloadAll}>
          <DownloadIcon />
          {count > 1 ? t.downloadAll : t.downloadOne}
        </Button>
        <Button variant="outline" size="lg" onClick={() => setPreviewIndex(0)}>
          <EyeIcon />
          {count > 1 ? galleryText.open : galleryText.preview}
        </Button>
        {progress && (
          <Progress value={progress.page} max={progress.total} className="w-full max-w-56 gap-2">
            <ProgressLabel className="font-normal text-muted-foreground tabular-nums">
              {t.progress(progress.page, progress.total)}
            </ProgressLabel>
          </Progress>
        )}
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {failed ? (
            <span className="text-destructive">{t.failed}</span>
          ) : done ? (
            t.done(done.count, formatBytes(done.size, locale))
          ) : null}
        </p>
      </div>
      {done && <ContinueWith files={() => done.files} />}
      <PageGrid aria-label={t.list}>
        {pages.sizes.map((_, index) => (
          <ImageCell
            key={`page-${index + 1}`}
            t={t}
            previewLabel={galleryText.preview}
            pages={pages}
            index={index}
            onPreview={openPreview}
            onDownload={downloadPage}
          />
        ))}
      </PageGrid>
      <ImageGallery
        items={galleryItems}
        index={previewIndex}
        onIndexChange={setPreviewIndex}
        renderThumb={(_, itemIndex) => <PageThumbnail pages={pages} index={itemIndex} className="h-full" />}
      />
    </div>
  );
}

const ImageCell = memo(function ImageCell({
  t,
  previewLabel,
  pages,
  index,
  onPreview,
  onDownload,
}: {
  t: Texts;
  previewLabel: string;
  pages: PdfPages;
  index: number;
  onPreview: (index: number) => void;
  onDownload: (page: number) => Promise<void>;
}) {
  return (
    <PageCell
      label={index + 1}
      actions={
        <>
          <PageButton aria-label={`${previewLabel}: ${t.page(index + 1)}`} onClick={() => onPreview(index)}>
            <EyeIcon />
          </PageButton>
          <PageButton aria-label={`${t.download}: ${t.page(index + 1)}`} onClick={() => onDownload(index + 1)}>
            <DownloadIcon />
          </PageButton>
        </>
      }
    >
      <button
        type="button"
        aria-label={`${previewLabel}: ${t.page(index + 1)}`}
        onClick={() => onPreview(index)}
        className="group/thumb relative block w-full cursor-zoom-in rounded-sm text-left outline-offset-2 transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <PageThumbnail pages={pages} index={index} />
        <span
          aria-hidden
          className="pointer-events-none absolute right-2 bottom-2 grid size-7 place-items-center rounded-md border bg-background/90 text-foreground opacity-0 shadow-xs backdrop-blur-xs transition-opacity group-hover/thumb:opacity-100"
        >
          <EyeIcon className="size-3.5" />
        </span>
      </button>
    </PageCell>
  );
});
