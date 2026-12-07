import type { PDFDocumentProxy } from "pdfjs-dist";
import { useDeferredValue, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { AlertTriangleIcon, DownloadIcon, FileTextIcon, LoaderCircleIcon, PlayIcon } from "~/components/icons";
import { JobProgress } from "~/components/job-progress";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { ModelStatus } from "~/components/model-status";
import { PageStrip } from "~/components/page-strip";
import { PageView } from "~/components/page-view";
import { type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { PdfLoading } from "~/components/pdf-workspace";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { isLowMemoryDevice } from "~/lib/memory";
import { useModel } from "~/lib/model";
import { useNumberLocale } from "~/lib/numbers";
import type { OcrBox } from "~/lib/ocr/engine";
import { type OcrReader, ocrDownloadSize, openOcrReader } from "~/lib/ocr/reader";
import type { Lang } from "~/lib/paths";
import { renderPage } from "~/lib/pdf";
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

async function readPage(engine: OcrReader, document: PDFDocumentProxy, index: number, covered: Rect[]): Promise<PageOcr> {
  const canvas = await renderPage(document, index + 1, { width: isLowMemoryDevice() ? 1100 : 1500 });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) return { state: "failed" };
  const result = await engine.read(blob, 0, () => undefined);
  if (!("text" in result)) return { state: "failed" };
  return { state: "done", original: result.text, text: result.text, boxes: uncovered(result.boxes, covered) };
}

export default function PdfOcr({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<{ id: string; file: File } | null>(null);
  const [paused, setPaused] = useState(false);
  const [modelFor, setModelFor] = useState<string>();
  const reader = useModel({
    open: openOcrReader,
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
  const job = useRef(0);
  const ready = reader.model.state === "ready";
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
      const read = await readPage(engine, pdf.document, index, covered).catch((): PageOcr => ({ state: "failed" }));
      if (!live()) return;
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
  const fullText = joinOcrPages(pages.map(textOf), t.pageTitle);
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

  function progress() {
    if (paused && active >= 0) {
      return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <p className="text-sm text-muted-foreground tabular-nums">{t.paused(processed, count)}</p>
          <Button variant="outline" onClick={() => onPause(false)}>
            <PlayIcon />
            {t.resume}
          </Button>
        </div>
      );
    }
    if (!running) return null;
    if (needsModel && !ready) {
      return <ModelStatus lang={lang} model={reader.model} size={reader.size} onRetry={reader.retry} onCancel={cancel} />;
    }
    return <JobProgress label={t.progress(active + 1, count)} value={processed / count} onCancel={cancel} />;
  }

  function placeholder() {
    if (current.state === "reading") return t.readingPage(selected + 1);
    if (current.state === "done") return t.emptyPage;
    if (current.state === "failed") return "";
    return t.waiting;
  }

  function pageNote() {
    if (current.state === "own") return <p className="text-sm text-pretty text-muted-foreground">{t.ownPage}</p>;
    if (current.state === "failed") {
      return (
        <p role="alert" className="text-sm text-destructive">
          {t.failedPage}
        </p>
      );
    }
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

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar title={file.name} meta={`${t.pages(count)} · ${formatBytes(file.size, locale)}`}>
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
        </CanvasBar>

        {progress()}

        <div className="grid flex-1 content-start gap-4 [--stage-h:min(64dvh,40rem)] lg:grid-cols-2">
          <PageView pages={pdf} index={selected} label={t.pageTitle(selected + 1)} />
          <div className="grid content-start gap-2">
            <label htmlFor={`${id}-text`} className="text-xs font-medium text-muted-foreground">
              {t.pageTitle(selected + 1)}
            </label>
            <Textarea
              id={`${id}-text`}
              rows={14}
              value={textOf(current)}
              readOnly={current.state !== "done"}
              onChange={(event) => edit(selected, event.target.value)}
              placeholder={placeholder()}
              className="min-h-80 text-sm leading-relaxed"
            />
            {pageNote()}
          </div>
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
      </Canvas>

      <Panel aria-label={texts.name}>
        <MemoryWarning neededMb={Math.max(120, count * 18)} />
        <PanelGroup label={t.summaryTitle}>
          <div className="grid gap-1.5 text-sm text-pretty text-muted-foreground tabular-nums">
            <p>{running ? t.progress(active + 1, count) : t.doneSummary(processed, count)}</p>
            {skipped > 0 && <p>{skipped === count ? t.allOwn : t.skipped(skipped)}</p>}
            {failed > 0 && <p className="text-destructive">{t.failedPages(failed)}</p>}
            {unplaced > 0 && <p>{t.unplacedTotal(unplaced)}</p>}
          </div>
          <p className="text-xs text-pretty text-muted-foreground">{t.searchableHint}</p>
        </PanelGroup>

        <PanelResult>
          <MainButton size="lg" className="w-full" disabled={running || exporting || !layered} onClick={() => void downloadSearchablePdf()}>
            <DownloadIcon />
            {exporting ? t.buildingPdf : t.downloadPdf}
          </MainButton>
          {exportFailed && (
            <p role="alert" className="text-sm text-destructive">
              {t.exportFailed}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            {fullText && <CopyButton value={fullText} label={t.copyAll} />}
            <Button variant="outline" size="sm" disabled={!fullText} onClick={downloadTxt}>
              <FileTextIcon />
              .txt
            </Button>
          </div>
          {exported && <ContinueWith className="w-full justify-center" files={() => [exported]} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
