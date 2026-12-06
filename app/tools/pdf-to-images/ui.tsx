import { DownloadIcon } from "lucide-react";
import { memo, useCallback, useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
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
import { saveBlob } from "~/lib/download";
import { formatBytes, zipFiles } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { pdfProblems } from "~/lib/pdf-problems";
import { imageName, type PageFormat, pageImage, type PageQuality, zipName } from "./logic";

const texts = {
  es: {
    pages: (count: number) => (count === 1 ? "1 página" : `${count} páginas`),
    reading: "Leyendo…",
    list: "Páginas",
    page: (number: number) => `página ${number}`,
    format: "Formato",
    quality: "Calidad",
    normal: "Normal",
    high: "Alta",
    download: "Descargar",
    downloadAll: "Descargar todas",
    downloadOne: "Descargar imagen",
    progress: (page: number, total: number) => `Página ${page} de ${total}`,
    done: (count: number, size: string) =>
      count === 1 ? `Listo: 1 imagen, ${size}.` : `Listo: ${count} imágenes, ${size}.`,
    failed: "No se pudo convertir. Vuelve a intentarlo.",
  },
  pt: {
    pages: (count: number) => (count === 1 ? "1 página" : `${count} páginas`),
    reading: "Lendo…",
    list: "Páginas",
    page: (number: number) => `página ${number}`,
    format: "Formato",
    quality: "Qualidade",
    normal: "Normal",
    high: "Alta",
    download: "Baixar",
    downloadAll: "Baixar todas",
    downloadOne: "Baixar imagem",
    progress: (page: number, total: number) => `Página ${page} de ${total}`,
    done: (count: number, size: string) =>
      count === 1 ? `Pronto: 1 imagem, ${size}.` : `Pronto: ${count} imagens, ${size}.`,
    failed: "Não foi possível converter. Tente de novo.",
  },
  en: {
    pages: (count: number) => (count === 1 ? "1 page" : `${count} pages`),
    reading: "Reading…",
    list: "Pages",
    page: (number: number) => `page ${number}`,
    format: "Format",
    quality: "Quality",
    normal: "Normal",
    high: "High",
    download: "Download",
    downloadAll: "Download all",
    downloadOne: "Download image",
    progress: (page: number, total: number) => `Page ${page} of ${total}`,
    done: (count: number, size: string) => (count === 1 ? `Done: 1 image, ${size}.` : `Done: ${count} images, ${size}.`),
    failed: "The conversion failed. Try again.",
  },
};

type Texts = (typeof texts)[Lang];
type Source = { id: string; file: File };
type EditorProps = { lang: Lang; file: File; onFiles: (files: File[]) => void };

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
  const t = texts[lang];
  const state = usePdfPages(file);

  if (state.status === "ready") return <Converter lang={lang} file={file} onFiles={onFiles} pages={state.pages} />;
  return (
    <PdfHeader
      lang={lang}
      file={file}
      onFiles={onFiles}
      meta={
        state.status === "loading" ? t.reading : <span className="text-destructive">{pdfProblems[lang][state.problem]}</span>
      }
    />
  );
}

function Converter({ lang, file, onFiles, pages }: EditorProps & { pages: PdfPages }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [format, setFormat] = useState<PageFormat>("jpeg");
  const [quality, setQuality] = useState<PageQuality>("normal");
  const [progress, setProgress] = useState<{ page: number; total: number } | null>(null);
  const [done, setDone] = useState<{ count: number; size: number; files: File[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const run = useRef(0);
  const count = pages.sizes.length;

  useEffect(() => {
    const current = run;
    return () => {
      current.current += 1;
    };
  }, []);

  function restart() {
    run.current += 1;
    setProgress(null);
    setDone(null);
    setFailed(false);
  }

  const downloadPage = useCallback(
    async (page: number) => {
      setFailed(false);
      try {
        const blob = await pageImage(pages.document, page, pages.sizes[page - 1], format, quality);
        saveBlob(blob, imageName(file.name, page, count, format));
      } catch {
        setFailed(true);
      }
    },
    [pages, file.name, count, format, quality],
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
        const blob = await pageImage(pages.document, page, pages.sizes[page - 1], format, quality);
        if (run.current !== ticket) return;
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
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button size="lg" onClick={downloadAll}>
          <DownloadIcon />
          {count > 1 ? t.downloadAll : t.downloadOne}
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
          <ImageCell key={index} t={t} pages={pages} index={index} onDownload={downloadPage} />
        ))}
      </PageGrid>
    </div>
  );
}

const ImageCell = memo(function ImageCell({
  t,
  pages,
  index,
  onDownload,
}: {
  t: Texts;
  pages: PdfPages;
  index: number;
  onDownload: (page: number) => Promise<void>;
}) {
  return (
    <PageCell
      label={index + 1}
      actions={
        <PageButton aria-label={`${t.download}: ${t.page(index + 1)}`} onClick={() => onDownload(index + 1)}>
          <DownloadIcon />
        </PageButton>
      }
    >
      <PageThumbnail pages={pages} index={index} />
    </PageCell>
  );
});
