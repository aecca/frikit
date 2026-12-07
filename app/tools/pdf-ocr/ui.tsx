import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, FileScanIcon, FileTextIcon, LoaderCircleIcon } from "~/components/icons";
import { JobProgress } from "~/components/job-progress";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { ModelStatus } from "~/components/model-status";
import { type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { PdfLoading } from "~/components/pdf-workspace";
import { ThumbStrip } from "~/components/thumb-strip";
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
import { ocrDownloadSize, openOcrReader } from "~/lib/ocr/reader";
import type { Lang } from "~/lib/paths";
import { renderPage } from "~/lib/pdf";
import { editProblem, pdfBlob, pdfName } from "~/lib/pdf-edit";
import { embedOcrTextLayer, joinOcrPages } from "./logic";

type PageOcr = { status: "waiting" | "working" | "done" | "failed"; text: string; boxes: OcrBox[]; preview?: string };

export default function PdfOcr({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<{ id: string; file: File } | null>(null);
  const reader = useModel({ open: openOcrReader, size: ocrDownloadSize, needed: source !== null });

  function open(files: File[]) {
    const [file] = files;
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  if (!source) {
    return (
      <WorkspaceEmpty className="gap-3">
        <FileDrop lang={lang} kind="pdf" onFiles={open} />
        <ModelStatus lang={lang} model={reader.model} size={reader.size} onRetry={reader.retry} />
      </WorkspaceEmpty>
    );
  }

  return <Loader key={source.id} lang={lang} file={source.file} reader={reader} onFiles={open} />;
}

function Loader({
  lang,
  file,
  reader,
  onFiles,
}: {
  lang: Lang;
  file: File;
  reader: ReturnType<typeof useModel<Awaited<ReturnType<typeof openOcrReader>>>>;
  onFiles: (files: File[]) => void;
}) {
  const state = usePdfPages(file, editProblem);
  if (state.status !== "ready") {
    return <PdfLoading lang={lang} file={file} problem={state.status === "problem" ? state.problem : undefined} onFiles={onFiles} />;
  }
  return <OcrStudio lang={lang} file={file} data={state.data} pdf={state.pages} reader={reader} onFiles={onFiles} />;
}

function OcrStudio({
  lang,
  file,
  data,
  pdf,
  reader,
  onFiles,
}: {
  lang: Lang;
  file: File;
  data: Uint8Array;
  pdf: PdfPages;
  reader: ReturnType<typeof useModel<Awaited<ReturnType<typeof openOcrReader>>>>;
  onFiles: (files: File[]) => void;
}) {
  const count = pdf.sizes.length;
  const texts = useMessages().tools["pdf-ocr"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [selected, setSelected] = useState(0);
  const [pages, setPages] = useState<PageOcr[]>(() => Array.from({ length: count }, () => ({ status: "waiting", text: "", boxes: [] })));
  const [running, setRunning] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportedPdf, setExportedPdf] = useState<File | null>(null);
  const aborted = useRef(false);
  const started = useRef(false);

  const runAll = useEffectEvent(async () => {
    const engine = reader.engine.current;
    if (!engine || started.current) return;
    started.current = true;
    aborted.current = false;
    setRunning(true);
    const renderWidth = isLowMemoryDevice() ? 1100 : 1500;
    try {
      for (let i = 0; i < count; i += 1) {
        if (aborted.current) break;
        setPages((prev) => prev.map((p, idx) => (idx === i ? { ...p, status: "working" } : p)));
        try {
          const canvas = await renderPage(pdf.document, i + 1, { width: renderWidth });
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
          const preview = canvas.toDataURL("image/jpeg", 0.72);
          canvas.width = 0;
          canvas.height = 0;
          if (!blob || aborted.current) break;
          const result = await engine.read(blob, 0, () => undefined);
          if (aborted.current) break;
          if ("text" in result) {
            setPages((prev) =>
              prev.map((p, idx) => (idx === i ? { status: "done", text: result.text, boxes: result.boxes, preview } : p)),
            );
          } else {
            setPages((prev) => prev.map((p, idx) => (idx === i ? { ...p, status: "failed", preview } : p)));
          }
        } catch {
          setPages((prev) => prev.map((p, idx) => (idx === i ? { ...p, status: "failed" } : p)));
        }
      }
    } finally {
      setRunning(false);
    }
  });

  useEffect(() => {
    if (reader.model.state === "ready" && !started.current) void runAll();
  }, [reader.model.state]);

  useEffect(
    () => () => {
      aborted.current = true;
    },
    [],
  );

  function cancel() {
    aborted.current = true;
    setRunning(false);
  }

  function editPageText(index: number, nextText: string) {
    setPages((prev) => prev.map((p, idx) => (idx === index ? { ...p, text: nextText } : p)));
  }

  const doneCount = pages.filter((p) => p.status === "done" || p.status === "failed").length;
  const fullText = joinOcrPages(
    pages.map((p) => p.text),
    t.pageTitle,
  );
  const hasAnyText = pages.some((p) => p.text.trim().length > 0);
  const current = pages[selected] ?? pages[0];

  async function downloadSearchablePdf() {
    setExporting(true);
    try {
      const bytes = await embedOcrTextLayer(
        data,
        pages.map((p) => p.boxes),
      );
      const name = pdfName(file.name, t.suffix);
      const outFile = new File([pdfBlob(bytes)], name, { type: "application/pdf" });
      saveBlob(outFile, name);
      setExportedPdf(outFile);
    } finally {
      setExporting(false);
    }
  }

  function downloadTxt() {
    if (!fullText) return;
    saveBlob(new Blob([fullText], { type: "text/plain;charset=utf-8" }), `${baseName(file.name)}.txt`);
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar title={file.name} meta={`${t.pages(count)} · ${formatBytes(file.size, locale)}`}>
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
        </CanvasBar>

        {reader.model.state !== "ready" && (
          <ModelStatus lang={lang} model={reader.model} size={reader.size} onRetry={reader.retry} onCancel={cancel} />
        )}

        {running && <JobProgress label={t.progress(Math.min(doneCount + 1, count), count)} value={doneCount / Math.max(1, count)} onCancel={cancel} />}

        <div className="grid flex-1 gap-4 lg:grid-cols-2">
          <div className="grid min-h-72 place-items-center overflow-hidden rounded-xl border bg-card/70 p-3">
            {current?.preview ? (
              <img src={current.preview} alt={t.pageTitle(selected + 1)} className="max-h-[min(56dvh,30rem)] max-w-full rounded-md object-contain shadow-xs" />
            ) : (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                {current?.status === "working" ? <LoaderCircleIcon className="size-4 animate-spin" /> : <FileScanIcon className="size-4" />}
                <span>{current?.status === "working" ? t.readingPage(selected + 1) : t.waiting}</span>
              </div>
            )}
          </div>

          <div className="grid content-start gap-2">
            <label htmlFor={`${id}-text`} className="text-xs font-medium text-muted-foreground">
              {t.pageTitle(selected + 1)}
            </label>
            <Textarea
              id={`${id}-text`}
              rows={14}
              value={current?.text ?? ""}
              onChange={(event) => editPageText(selected, event.target.value)}
              placeholder={current?.status === "done" ? t.emptyPage : t.waiting}
              className="min-h-[20rem] text-sm leading-relaxed"
            />
          </div>
        </div>

        {count > 1 && (
          <ThumbStrip
            selectedId={String(selected)}
            onSelect={(next) => setSelected(Number(next))}
            items={pages.map((page, index) => ({
              id: String(index),
              name: t.pageTitle(index + 1),
              preview: page.preview,
              failed: page.status === "failed",
              note: page.status === "done" ? "✓" : page.status === "working" ? "…" : String(index + 1),
            }))}
          />
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        <MemoryWarning neededMb={Math.max(120, count * 18)} />
        <PanelGroup label={t.summaryTitle}>
          <p className="text-sm text-muted-foreground tabular-nums">
            {running ? t.progress(Math.min(doneCount + 1, count), count) : t.doneSummary(doneCount, count)}
          </p>
          <p className="text-xs text-pretty text-muted-foreground">{t.searchableHint}</p>
        </PanelGroup>

        <PanelResult>
          <MainButton size="lg" className="w-full" disabled={running || exporting || !hasAnyText} onClick={() => void downloadSearchablePdf()}>
            <DownloadIcon />
            {exporting ? t.buildingPdf : t.downloadPdf}
          </MainButton>
          <div className="grid grid-cols-2 gap-2">
            {fullText && <CopyButton value={fullText} label={t.copyAll} />}
            <Button variant="outline" size="sm" disabled={!hasAnyText} onClick={downloadTxt}>
              <FileTextIcon />
              .txt
            </Button>
          </div>
          {exportedPdf && <ContinueWith className="w-full justify-center" files={() => [exportedPdf]} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
