import type { PDFDocumentProxy } from "pdfjs-dist";
import { type CSSProperties, useDeferredValue, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { AlertTriangleIcon, DownloadIcon, FileTextIcon, LoaderCircleIcon, PlayIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { ModelStatus } from "~/components/model-status";
import { PageStrip } from "~/components/page-strip";
import { PageView } from "~/components/page-view";
import { type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { PdfLoading } from "~/components/pdf-workspace";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { isLowMemoryDevice } from "~/lib/memory";
import { useModel } from "~/lib/model";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { OcrBox } from "~/lib/ocr/engine";
import { type OcrReader, ocrDownloadSize, openOcrReader } from "~/lib/ocr/reader";
import type { Lang } from "~/lib/paths";
import { preparePdf, renderPage } from "~/lib/pdf";
import { editProblem, pdfBlob, pdfName } from "~/lib/pdf-edit";
import { type Corrected, correctBoxes, embedOcrTextLayer, hasOwnText, joinOcrPages, ownText, type Rect, textRects, uncovered } from "./logic";

type PageOcr =
  | { state: "checking" }
  | { state: "waiting" | "reading"; covered: Rect[] }
  | { state: "own"; text: string }
  | { state: "done"; original: string; text: string; boxes: OcrBox[] }
  | { state: "failed" };

type Pending = Extract<PageOcr, { state: "checking" | "waiting" | "reading" }>;
type Done = Extract<PageOcr, { state: "done" }>;
type Reader = ReturnType<typeof useModel<OcrReader>>;
type Session = { reader: Reader; paused: boolean; onPause: (paused: boolean) => void; onNeedModel: () => void };

const corrections = new WeakMap<Done, Corrected>();

function corrected(page: Done) {
  const known = corrections.get(page);
  if (known) return known;
  const found = correctBoxes(page.original, page.text, page.boxes);
  corrections.set(page, found);
  return found;
}

function isPending(page: PageOcr): page is Pending {
  return page.state === "checking" || page.state === "waiting" || page.state === "reading";
}

function textOf(page: PageOcr) {
  return page.state === "own" || page.state === "done" ? page.text : "";
}

async function checkPage(document: PDFDocumentProxy, index: number): Promise<PageOcr> {
  const page = await document.getPage(index + 1);
  const content = await page.getTextContent();
  const pieces = content.items.flatMap((item) => ("str" in item ? [item] : []));
  const text = ownText(pieces);
  if (hasOwnText(text)) return { state: "own", text };
  return { state: "waiting", covered: textRects(pieces, page.getViewport({ scale: 1 })) };
}

async function readPage(
  engine: OcrReader,
  document: PDFDocumentProxy,
  index: number,
  covered: Rect[],
  onLines: (done: number, total: number) => void,
): Promise<PageOcr> {
  const canvas = await renderPage(document, index + 1, { width: isLowMemoryDevice() ? 1100 : 1500 });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) return { state: "failed" };
  const result = await engine.read(blob, 0, onLines);
  if (!("text" in result)) return { state: "failed" };
  return { state: "done", original: result.text, text: result.text, boxes: uncovered(result.boxes, covered) };
}

async function openPdfReader(options: Parameters<typeof openOcrReader>[0]) {
  await preparePdf();
  return openOcrReader(options);
}

export default function PdfOcr({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<{ id: string; file: File } | null>(null);
  const [paused, setPaused] = useState(false);
  const [modelFor, setModelFor] = useState<string>();
  const reader = useModel({
    open: openPdfReader,
    size: ocrDownloadSize,
    needed: source !== null && modelFor === source.id && !paused,
  });

  function open(files: File[]) {
    const [file] = files;
    if (!file) return;
    setPaused(false);
    setSource({ id: crypto.randomUUID(), file });
  }

  if (!source) {
    return (
      <WorkspaceEmpty className="gap-3">
        <FileDrop lang={lang} kind="pdf" onFiles={open} />
        <ModelStatus lang={lang} model={reader.model} size={reader.size} onRetry={reader.retry} />
      </WorkspaceEmpty>
    );
  }

  const session: Session = { reader, paused, onPause: setPaused, onNeedModel: () => setModelFor(source.id) };
  return <Loader key={source.id} lang={lang} file={source.file} session={session} onFiles={open} />;
}

function Loader({ lang, file, session, onFiles }: { lang: Lang; file: File; session: Session; onFiles: (files: File[]) => void }) {
  const state = usePdfPages(file, editProblem);
  if (state.status !== "ready") {
    return <PdfLoading lang={lang} file={file} problem={state.status === "problem" ? state.problem : undefined} onFiles={onFiles} />;
  }
  return <OcrStudio lang={lang} file={file} data={state.data} pdf={state.pages} session={session} onFiles={onFiles} />;
}

function OcrStudio({
  lang,
  file,
  data,
  pdf,
  session,
  onFiles,
}: {
  lang: Lang;
  file: File;
  data: Uint8Array;
  pdf: PdfPages;
  session: Session;
  onFiles: (files: File[]) => void;
}) {
  const { reader, paused, onPause, onNeedModel } = session;
  const count = pdf.sizes.length;
  const texts = useMessages().tools["pdf-ocr"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [selected, setSelected] = useState(0);
  const [pages, setPages] = useState<PageOcr[]>(() => Array.from({ length: count }, () => ({ state: "checking" })));
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState<File | null>(null);
  const [exportFailed, setExportFailed] = useState(false);
  const [lines, setLines] = useState<{ index: number; done: number; total: number } | null>(null);
  const job = useRef(0);
  const ready = reader.model.state === "ready";
  const model = useMessages().components.modelStatus;
  const settled = useDeferredValue(pages);

  function setPage(index: number, page: PageOcr) {
    setPages((current) => current.map((item, at) => (at === index ? page : item)));
  }

  const run = useEffectEvent(async (ticket: number) => {
    const live = () => job.current === ticket;
    for (const [index, page] of pages.entries()) {
      if (!isPending(page)) continue;
      let covered: Rect[];
      if (page.state === "checking") {
        const checked = await checkPage(pdf.document, index).catch((): PageOcr => ({ state: "waiting", covered: [] }));
        if (!live()) return;
        setPage(index, checked);
        if (checked.state !== "waiting") continue;
        covered = checked.covered;
      } else covered = page.covered;
      const engine = reader.engine.current;
      if (!engine) {
        onNeedModel();
        return;
      }
      setPage(index, { state: "reading", covered });
      setLines(null);
      const read = await readPage(engine, pdf.document, index, covered, (done, total) => {
        if (live()) setLines({ index, done, total });
      }).catch((): PageOcr => ({ state: "failed" }));
      if (!live()) return;
      setLines(null);
      setPage(index, read);
    }
  });

  useEffect(() => {
    if (paused) return;
    void run(++job.current);
    return () => {
      job.current += 1;
    };
  }, [paused, ready]);

  function cancel() {
    job.current += 1;
    onPause(true);
    if (!ready) reader.stop();
    setPages((current) => current.map((page) => (page.state === "reading" ? { state: "waiting", covered: page.covered } : page)));
  }

  function edit(index: number, text: string) {
    setPages((current) => current.map((page, at) => (at === index && page.state === "done" ? { ...page, text } : page)));
    setExported(null);
  }

  const active = pages.findIndex(isPending);
  const running = !paused && active >= 0;
  const processed = pages.filter((page) => !isPending(page)).length;
  const needsModel = pages.some((page) => page.state === "waiting" || page.state === "reading");
  const skipped = pages.filter((page) => page.state === "own").length;
  const failed = pages.filter((page) => page.state === "failed").length;
  const unplaced = settled.reduce((sum, page) => sum + (page.state === "done" ? corrected(page).unplaced : 0), 0);
  const shown = settled[selected];
  const unplacedHere = shown?.state === "done" ? corrected(shown).unplaced : 0;
  const current = pages[selected];
  const fullText = pages.some((page) => textOf(page).trim()) ? joinOcrPages(pages.map(textOf), t.pageTitle) : "";
  const layered = pages.some((page) => page.state === "done" && page.boxes.length > 0);

  async function downloadSearchablePdf() {
    setExporting(true);
    setExportFailed(false);
    try {
      const bytes = await embedOcrTextLayer(
        data,
        pages.map((page) => (page.state === "done" ? corrected(page).boxes : undefined)),
      );
      const name = pdfName(file.name, t.suffix);
      const output = new File([pdfBlob(bytes)], name, { type: "application/pdf" });
      saveBlob(output, name);
      setExported(output);
    } catch {
      setExportFailed(true);
    } finally {
      setExporting(false);
    }
  }

  function downloadTxt() {
    if (!fullText) return;
    saveBlob(new Blob([fullText], { type: "text/plain;charset=utf-8" }), `${baseName(file.name)}.txt`);
  }

  const reading = running && pages[active]?.state === "reading";
  const fraction = reading && lines?.index === active && lines.total > 0 ? lines.done / lines.total : 0;
  const overall = count > 0 ? (processed + fraction) / count : 0;
  const loading = needsModel && !ready;
  const modelValue = reader.model.state === "downloading" && reader.model.total > 0 ? reader.model.loaded / reader.model.total : null;

  function modelState() {
    if (reader.model.state === "failed") {
      return (
        <div className="m-auto p-6">
          <ModelStatus lang={lang} model={reader.model} size={reader.size} onRetry={reader.retry} />
        </div>
      );
    }
    if (reader.model.state === "downloading") {
      const { loaded, total } = reader.model;
      return (
        <Working
          className="flex-1"
          title={model.downloading}
          detail={total > 0 ? model.downloaded(formatNumber(loaded / 1048576, locale, 1), formatBytes(total, locale)) : undefined}
          value={modelValue}
          onCancel={cancel}
        />
      );
    }
    return <Working className="flex-1" title={model.preparing} onCancel={cancel} />;
  }

  function body() {
    if (current.state === "done" || current.state === "own") {
      return (
        <Textarea
          aria-labelledby={`${id}-title`}
          value={current.text}
          readOnly={current.state !== "done"}
          onChange={(event) => edit(selected, event.target.value)}
          placeholder={t.emptyPage}
          className="min-h-56 flex-1 resize-none rounded-none border-0 bg-transparent px-4 py-3.5 text-sm leading-relaxed focus-visible:ring-0 lg:min-h-0 lg:field-sizing-fixed md:text-[15px]"
        />
      );
    }
    if (current.state === "failed") {
      return (
        <p role="alert" className="m-auto p-6 text-center text-sm text-destructive">
          {t.failedPage}
        </p>
      );
    }
    if (paused) {
      return (
        <div className="m-auto grid justify-items-center gap-3 p-6 text-center">
          <p className="text-sm text-muted-foreground tabular-nums">{t.paused(processed, count)}</p>
          <Button variant="outline" onClick={() => onPause(false)}>
            <PlayIcon />
            {t.resume}
          </Button>
        </div>
      );
    }
    if (loading) return modelState();
    if (current.state === "reading") {
      const mine = lines?.index === selected && lines.total > 0 ? lines : undefined;
      return (
        <Working
          className="flex-1"
          title={t.readingPage(selected + 1)}
          detail={mine ? t.lines(mine.done, mine.total) : undefined}
          value={mine ? mine.done / mine.total : null}
          onCancel={cancel}
        />
      );
    }
    return <Working className="flex-1" title={t.waiting} detail={active >= 0 ? t.progress(active + 1, count) : undefined} />;
  }

  function pageNote() {
    if (current.state === "own") return <p className="text-sm text-pretty text-muted-foreground">{t.ownPage}</p>;
    if (current.state === "done" && unplacedHere > 0) {
      return (
        <p role="status" className="flex items-start gap-2 text-sm text-pretty text-muted-foreground">
          <AlertTriangleIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
          {t.unplaced(unplacedHere)}
        </p>
      );
    }
    return null;
  }

  const note = pageNote();
  const pageText = textOf(current);

  const ratio = pdf.sizes[selected].width / pdf.sizes[selected].height;
  const notes = [
    skipped > 0 ? { text: skipped === count ? t.allOwn : t.skipped(skipped) } : undefined,
    failed > 0 ? { text: t.failedPages(failed), danger: true } : undefined,
    unplaced > 0 ? { text: t.unplacedTotal(unplaced) } : undefined,
    exportFailed ? { text: t.exportFailed, danger: true } : undefined,
  ].filter((item) => item !== undefined);

  function actions(wide: boolean) {
    const main = running ? (
      <WorkingButton
        className={wide ? "h-9 w-64" : "h-10 min-w-0 flex-1"}
        label={loading ? model.downloading : t.progress(active + 1, count)}
        value={loading ? modelValue : overall}
      />
    ) : exporting ? (
      <WorkingButton className={wide ? "h-9 w-64" : "h-10 min-w-0 flex-1"} label={t.buildingPdf} />
    ) : (
      <MainButton size={wide ? "default" : "lg"} className={wide ? undefined : "min-w-0 flex-1"} disabled={!layered} onClick={() => void downloadSearchablePdf()}>
        <DownloadIcon />
        {t.downloadPdf}
      </MainButton>
    );
    return (
      <>
        {fullText && <CopyButton value={fullText} label={t.copyAll} size={wide ? "default" : "sm"} compact={!wide} />}
        {fullText && (
          <Button variant="outline" size={wide ? "default" : "sm"} className={wide ? undefined : "h-10"} onClick={downloadTxt}>
            <FileTextIcon />
            .txt
          </Button>
        )}
        {exported && wide && <ContinueWith files={() => [exported]} />}
        {main}
      </>
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name} className="@2xl/main:col-span-2">
        <CanvasBar title={file.name} meta={`${t.pages(count)} · ${formatBytes(file.size, locale)}`}>
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
          <span aria-hidden className="mx-1.5 hidden h-5 w-px bg-border @2xl/main:block" />
          <div className="hidden items-center gap-2 @2xl/main:flex">{actions(true)}</div>
        </CanvasBar>

        <MemoryWarning neededMb={Math.max(120, count * 18)} />
        {notes.length > 0 && (
          <div role="status" className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-pretty text-muted-foreground">
            {notes.map((item) => (
              <p key={item.text} className={item.danger ? "text-destructive" : undefined}>
                {item.text}
              </p>
            ))}
          </div>
        )}

        <div
          style={{ "--page-ratio": ratio } as CSSProperties}
          className="grid flex-1 content-start gap-4 lg:grid-cols-[minmax(0,min(50%,calc(var(--stage-h)*var(--page-ratio))))_minmax(0,1fr)]"
        >
          <PageView pages={pdf} index={selected} label={t.pageTitle(selected + 1)} />
          <section
            aria-labelledby={`${id}-title`}
            className="flex min-h-72 flex-col overflow-hidden rounded-xl bg-card shadow-raise ring-1 ring-border transition-shadow focus-within:ring-ring/60 max-lg:order-first"
          >
            <div className="flex h-11 shrink-0 items-center gap-2 border-b pr-1.5 pl-4">
              <h2 id={`${id}-title`} className="min-w-0 flex-1 truncate text-sm font-medium">
                {t.pageTitle(selected + 1)}
              </h2>
              {pageText && <CopyButton value={pageText} size="sm" variant="ghost" />}
            </div>
            {body()}
            {note && <div className="border-t px-4 py-3">{note}</div>}
          </section>
        </div>

        {count > 1 && (
          <PageStrip
            pages={pdf}
            index={selected}
            label={t.strip}
            pageLabel={t.pageTitle}
            note={(index) => {
              const page = pages[index];
              if (page.state === "reading") return <LoaderCircleIcon aria-hidden className="size-3.5 animate-spin" />;
              if (page.state === "failed") return <span className="text-destructive">{index + 1}</span>;
              return index + 1;
            }}
            onSelect={setSelected}
          />
        )}

        {exported && (
          <div className="flex flex-wrap gap-2 @2xl/main:hidden">
            <ContinueWith files={() => [exported]} />
          </div>
        )}

        <div className="sticky bottom-0 z-20 -mx-(--gutter) -mb-4 flex items-center gap-2 border-t bg-background px-(--gutter) py-3 @2xl/main:hidden">
          {actions(false)}
        </div>
      </Canvas>
    </Workspace>
  );
}
