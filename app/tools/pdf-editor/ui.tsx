import { cn } from "cn";
import {
  DownloadIcon,
  EraserIcon,
  FilePlus2Icon,
  FileUpIcon,
  HighlighterIcon,
  HistoryIcon,
  ImagePlusIcon,
  MousePointer2Icon,
  PenToolIcon,
  Redo2Icon,
  RotateCcwIcon,
  RotateCwIcon,
  ShieldAlertIcon,
  SquareIcon,
  Trash2Icon,
  TypeIcon,
  Undo2Icon,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "lucide-react";
import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { MemoryWarning } from "~/components/memory-warning";
import { loadPdfPages, PageThumbnail, PdfHeader, type PdfPages, usePagePreview, usePdfPages } from "~/components/pdf-pages";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Slider } from "~/components/ui/slider";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { renderPage } from "~/lib/pdf";
import { editProblem, normalizeRotation, pdfBlob, pdfName } from "~/lib/pdf-edit";
import { clearDraft, loadDraft, saveDraft, type SavedDraft } from "./draft";
import {
  type Annotation,
  type BoxAnnotation,
  clampCrop,
  type CropMargins,
  type DrawAnnotation,
  type EditorTool,
  emptyMeta,
  exportEditedPdf,
  type FlattenedPage,
  type ImageAnnotation,
  type PageItem,
  type PdfMeta,
  readPdfMeta,
  type TextAnnotation,
  zeroCrop,
} from "./logic";

type Source = { id: string; file: File; draft?: SavedDraft };
type Snapshot = { pages: PageItem[]; annotations: Annotation[]; meta: PdfMeta };
type PdfSourceEntry = { data: Uint8Array; pages: PdfPages; close?: () => void };

const colors = ["#111111", "#dc2626", "#2563eb", "#16a34a", "#ffffff"];
const highlightColors = ["#fde047", "#86efac", "#f9a8d4", "#93c5fd"];

function ptToMm(pt: number) {
  return Math.round((pt * 25.4) / 72);
}

function visualPageSize(page: PageItem, sources: PdfSourceEntry[]) {
  const base =
    page.source.kind === "blank"
      ? page.source
      : (sources[page.source.sourceIndex ?? 0]?.pages.sizes[page.source.pageIndex] ?? { width: 595, height: 842 });
  const turned = normalizeRotation(page.rotation) % 180 !== 0;
  return turned ? { width: base.height, height: base.width } : { width: base.width, height: base.height };
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = src;
  });
}

async function encodeImageFile(file: File): Promise<{ dataUrl: string; mime: "image/png" | "image/jpeg"; width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(objectUrl);
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(1, img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(img, 0, 0, width, height);
    const mime: "image/png" | "image/jpeg" = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
    const dataUrl = canvas.toDataURL(mime, 0.9);
    canvas.width = 0;
    canvas.height = 0;
    return { dataUrl, mime, width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function renderFlattenedPage(
  sources: PdfSourceEntry[],
  item: PageItem,
  annotations: Annotation[],
): Promise<FlattenedPage> {
  const size = visualPageSize(item, sources);
  const crop = clampCrop(item.crop, size.width, size.height);
  const outWidthPt = size.width - crop.left - crop.right;
  const outHeightPt = size.height - crop.top - crop.bottom;
  const dpiScale = Math.min(2.2, Math.sqrt(6_000_000 / Math.max(1, size.width * size.height)));
  const fullW = Math.max(1, Math.round(size.width * dpiScale));
  const fullH = Math.max(1, Math.round(size.height * dpiScale));

  const stage = document.createElement("canvas");
  stage.width = fullW;
  stage.height = fullH;
  const ctx = stage.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, fullW, fullH);

  if (item.source.kind === "base") {
    const entry = sources[item.source.sourceIndex ?? 0];
    if (entry) {
      const raw = await renderPage(entry.pages.document, item.source.pageIndex + 1, { scale: dpiScale });
      ctx.save();
      ctx.translate(fullW / 2, fullH / 2);
      ctx.rotate((normalizeRotation(item.rotation) * Math.PI) / 180);
      ctx.drawImage(raw, -raw.width / 2, -raw.height / 2);
      ctx.restore();
      raw.width = 0;
      raw.height = 0;
    }
  }

  for (const ann of annotations) {
    if (ann.kind === "image") {
      try {
        const img = await loadHtmlImage(ann.dataUrl);
        ctx.drawImage(img, ann.x * fullW, ann.y * fullH, ann.width * fullW, ann.height * fullH);
      } catch {
        // Skip unreadable image annotation during rasterization.
      }
    } else if (ann.kind === "highlight") {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = ann.color;
      ctx.fillRect(ann.x * fullW, ann.y * fullH, ann.width * fullW, ann.height * fullH);
      ctx.restore();
    } else if (ann.kind === "redact") {
      ctx.fillStyle = "#000000";
      ctx.fillRect(ann.x * fullW, ann.y * fullH, ann.width * fullW, ann.height * fullH);
    } else if (ann.kind === "rect") {
      ctx.strokeStyle = ann.color;
      ctx.lineWidth = 2 * dpiScale;
      ctx.strokeRect(ann.x * fullW, ann.y * fullH, ann.width * fullW, ann.height * fullH);
    } else if (ann.kind === "draw" && ann.points.length >= 2) {
      ctx.strokeStyle = ann.color;
      ctx.lineWidth = ann.strokeWidth * dpiScale;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(ann.points[0].x * fullW, ann.points[0].y * fullH);
      for (let i = 1; i < ann.points.length; i += 1) {
        ctx.lineTo(ann.points[i].x * fullW, ann.points[i].y * fullH);
      }
      ctx.stroke();
    } else if (ann.kind === "text") {
      const pxSize = ann.size * dpiScale;
      const lineHeight = pxSize * 1.25;
      ctx.font = `${pxSize}px Helvetica, Arial, sans-serif`;
      const lines = ann.text.split("\n");
      const maxW = Math.max(24 * dpiScale, ...lines.map((line) => ctx.measureText(line).width));
      const pad = 3 * dpiScale;
      if (ann.cover) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(ann.x * fullW - pad, ann.y * fullH - pad, maxW + pad * 2, lines.length * lineHeight + pad * 2);
      }
      ctx.fillStyle = ann.color;
      ctx.textBaseline = "top";
      lines.forEach((line, index) => {
        ctx.fillText(line, ann.x * fullW, ann.y * fullH + index * lineHeight);
      });
    }
  }

  let finalCanvas = stage;
  if (crop.top > 0 || crop.right > 0 || crop.bottom > 0 || crop.left > 0) {
    finalCanvas = document.createElement("canvas");
    finalCanvas.width = Math.max(1, Math.round(outWidthPt * dpiScale));
    finalCanvas.height = Math.max(1, Math.round(outHeightPt * dpiScale));
    finalCanvas
      .getContext("2d")
      ?.drawImage(
        stage,
        crop.left * dpiScale,
        crop.top * dpiScale,
        finalCanvas.width,
        finalCanvas.height,
        0,
        0,
        finalCanvas.width,
        finalCanvas.height,
      );
    stage.width = 0;
    stage.height = 0;
  }

  const blob = await new Promise<Blob | null>((resolve) => finalCanvas.toBlob(resolve, "image/jpeg", 0.92));
  finalCanvas.width = 0;
  finalCanvas.height = 0;
  if (!blob) throw new Error("Failed to encode page");
  return { jpegBytes: new Uint8Array(await blob.arrayBuffer()), width: outWidthPt, height: outHeightPt };
}

export default function PdfEditor({ lang }: { lang: Lang }) {
  const t = useMessages().tools["pdf-editor"].ui;
  const [source, setSource] = useState<Source | null>(null);
  const [savedDraft, setSavedDraft] = useState<SavedDraft | null>(null);

  useEffect(() => {
    let active = true;
    void loadDraft().then((found) => {
      if (active && found) setSavedDraft(found);
    });
    return () => {
      active = false;
    };
  }, []);

  function open(files: File[]) {
    const file = files[0];
    if (!file) return;
    void clearDraft();
    setSavedDraft(null);
    setSource({ id: crypto.randomUUID(), file });
  }

  function restoreDraft() {
    if (!savedDraft) return;
    const restoredFile = new File([savedDraft.baseBytes.slice()], savedDraft.fileName, { type: "application/pdf" });
    setSource({ id: crypto.randomUUID(), file: restoredFile, draft: savedDraft });
    setSavedDraft(null);
  }

  function discardDraft() {
    void clearDraft();
    setSavedDraft(null);
  }

  if (!source) {
    return (
      <div className="mx-auto grid w-full max-w-5xl gap-4 px-5 pt-6 pb-16 sm:px-8 sm:pt-8">
        {savedDraft && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3 text-sm">
            <HistoryIcon aria-hidden className="size-4 shrink-0 text-brand" />
            <p className="min-w-0 flex-1 text-pretty">
              {t.draftFound(savedDraft.fileName, savedDraft.pages.length, savedDraft.annotations.length)}
            </p>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={restoreDraft}>
                {t.draftRestore}
              </Button>
              <Button variant="ghost" size="sm" onClick={discardDraft}>
                {t.draftDiscard}
              </Button>
            </div>
          </div>
        )}
        <FileDrop lang={lang} kind="pdf" onFiles={open} />
      </div>
    );
  }
  return <Loader key={source.id} lang={lang} file={source.file} restoredDraft={source.draft} onFiles={open} />;
}

function Loader({
  lang,
  file,
  restoredDraft,
  onFiles,
}: {
  lang: Lang;
  file: File;
  restoredDraft?: SavedDraft;
  onFiles: (files: File[]) => void;
}) {
  const messages = useMessages();
  const t = messages.tools["pdf-editor"].ui;
  const state = usePdfPages(file, editProblem);
  const [initialMeta, setInitialMeta] = useState<PdfMeta>(restoredDraft?.meta ?? emptyMeta);

  useEffect(() => {
    if (state.status !== "ready" || restoredDraft) return;
    let active = true;
    void readPdfMeta(state.data).then((meta) => {
      if (active) setInitialMeta(meta);
    });
    return () => {
      active = false;
    };
  }, [state, restoredDraft]);

  if (state.status === "ready") {
    return (
      <Studio
        lang={lang}
        file={file}
        onFiles={onFiles}
        data={state.data}
        pages={state.pages}
        initialMeta={initialMeta}
        restoredDraft={restoredDraft}
      />
    );
  }
  return (
    <div className="mx-auto w-full max-w-5xl px-5 pt-6 pb-16 sm:px-8 sm:pt-8">
      <PdfHeader
        lang={lang}
        file={file}
        onFiles={onFiles}
        meta={
          state.status === "loading" ? t.reading : <span className="text-destructive">{messages.pdfProblems[state.problem]}</span>
        }
      />
    </div>
  );
}

function Studio({
  lang,
  file,
  onFiles,
  data,
  pages,
  initialMeta,
  restoredDraft,
}: {
  lang: Lang;
  file: File;
  onFiles: (files: File[]) => void;
  data: Uint8Array;
  pages: PdfPages;
  initialMeta: PdfMeta;
  restoredDraft?: SavedDraft;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const initialPages = useMemo<PageItem[]>(
    () =>
      restoredDraft?.pages.length
        ? restoredDraft.pages
        : pages.sizes.map((_, index) => ({
            id: `base-${index}`,
            source: { kind: "base", sourceIndex: 0, pageIndex: index },
            rotation: 0,
            crop: zeroCrop,
          })),
    [pages.sizes, restoredDraft],
  );

  const [extraEntries, setExtraEntries] = useState<PdfSourceEntry[]>([]);
  const [docPages, setDocPages] = useState<PageItem[]>(initialPages);
  const [annotations, setAnnotations] = useState<Annotation[]>(restoredDraft?.annotations ?? []);
  const [meta, setMeta] = useState<PdfMeta>(initialMeta);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const [activePageId, setActivePageId] = useState<string>(initialPages[0]?.id ?? "");
  const [tool, setTool] = useState<EditorTool>("select");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [color, setColor] = useState("#111111");
  const [highlightColor, setHighlightColor] = useState("#fde047");
  const [fontSize, setFontSize] = useState(14);
  const [coverText, setCoverText] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [noticeOpen, setNoticeOpen] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState<{ file: File; size: number } | null>(null);
  const [exportFailed, setExportFailed] = useState(false);
  const [appendError, setAppendError] = useState(false);
  const [draftSaved, setDraftSaved] = useState(Boolean(restoredDraft));
  const [draft, setDraft] = useState<BoxAnnotation | DrawAnnotation | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const appendPdfInputRef = useRef<HTMLInputElement>(null);
  const extraEntriesRef = useRef<PdfSourceEntry[]>([]);
  const dragMove = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const syncedMeta = useRef(Boolean(restoredDraft));
  const dirtyRef = useRef(Boolean(restoredDraft));

  const sources = useMemo<PdfSourceEntry[]>(() => [{ data, pages }, ...extraEntries], [data, pages, extraEntries]);

  useEffect(() => {
    extraEntriesRef.current = extraEntries;
  }, [extraEntries]);

  useEffect(
    () => () => {
      for (const entry of extraEntriesRef.current) entry.close?.();
    },
    [],
  );

  useEffect(() => {
    if (!restoredDraft || restoredDraft.extraSources.length === 0) return;
    let cancelled = false;
    void Promise.all(
      restoredDraft.extraSources.map(async (bytes) => {
        const opened = await loadPdfPages(bytes);
        return { data: bytes, pages: opened.pages, close: opened.close };
      }),
    )
      .then((loaded) => {
        if (cancelled) {
          for (const entry of loaded) entry.close?.();
          return;
        }
        setExtraEntries(loaded);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [restoredDraft]);

  useEffect(() => {
    if (syncedMeta.current) return;
    if (initialMeta.title || initialMeta.author || initialMeta.subject || initialMeta.keywords) {
      syncedMeta.current = true;
      setMeta(initialMeta);
    }
  }, [initialMeta]);

  useEffect(() => {
    if (!dirtyRef.current) return;
    const timer = setTimeout(() => {
      void saveDraft({
        savedAt: Date.now(),
        fileName: file.name,
        baseBytes: data,
        extraSources: extraEntries.map((entry) => entry.data),
        pages: docPages,
        annotations,
        meta,
      }).then((saved) => {
        if (saved) setDraftSaved(true);
      });
    }, 1000);
    return () => clearTimeout(timer);
  }, [file.name, data, extraEntries, docPages, annotations, meta]);

  const activePage = docPages.find((item) => item.id === activePageId) ?? docPages[0];
  const activeSourcePages =
    activePage?.source.kind === "base" ? sources[activePage.source.sourceIndex ?? 0]?.pages : undefined;
  const pageAnnotations = annotations.filter((ann) => ann.pageId === activePage?.id);
  const selected = annotations.find((ann) => ann.id === selectedId);
  const activeVisual = activePage ? visualPageSize(activePage, sources) : { width: 595, height: 842 };
  const basePreviewWidth = Math.round(560 * zoom);
  const previewUrl = usePagePreview(
    activeSourcePages,
    activePage?.source.kind === "base" ? activePage.source.pageIndex : 0,
    activeSourcePages ? basePreviewWidth : undefined,
  );

  const commit = useCallback(
    (nextPages: PageItem[], nextAnnotations: Annotation[], nextMeta: PdfMeta = meta) => {
      dirtyRef.current = true;
      setHistory((prev) => [...prev.slice(-39), { pages: docPages, annotations, meta }]);
      setFuture([]);
      setDocPages(nextPages);
      setAnnotations(nextAnnotations);
      setMeta(nextMeta);
      setExported(null);
    },
    [docPages, annotations, meta],
  );

  const undo = useCallback(() => {
    const last = history.at(-1);
    if (!last) return;
    setHistory((prev) => prev.slice(0, -1));
    setFuture((prev) => [{ pages: docPages, annotations, meta }, ...prev.slice(0, 39)]);
    setDocPages(last.pages);
    setAnnotations(last.annotations);
    setMeta(last.meta);
    setExported(null);
  }, [history, docPages, annotations, meta]);

  const redo = useCallback(() => {
    const next = future[0];
    if (!next) return;
    setFuture((prev) => prev.slice(1));
    setHistory((prev) => [...prev.slice(-39), { pages: docPages, annotations, meta }]);
    setDocPages(next.pages);
    setAnnotations(next.annotations);
    setMeta(next.meta);
    setExported(null);
  }, [future, docPages, annotations, meta]);

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    commit(
      docPages,
      annotations.filter((ann) => ann.id !== selectedId),
    );
    setSelectedId(null);
  }, [selectedId, commit, docPages, annotations]);

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
      if (typing) return;
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    } else if (!typing && (event.key === "Delete" || event.key === "Backspace") && selectedId) {
      event.preventDefault();
      deleteSelected();
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  function pointerPoint(event: ReactPointerEvent<HTMLDivElement>) {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }

  function handleStagePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!activePage || event.button !== 0) return;
    const pt = pointerPoint(event);
    if (tool === "select") {
      setSelectedId(null);
      return;
    }
    if (tool === "text") {
      const next: TextAnnotation = {
        id: crypto.randomUUID(),
        kind: "text",
        pageId: activePage.id,
        x: pt.x,
        y: pt.y,
        text: t.newText,
        size: fontSize,
        color,
        cover: coverText,
      };
      commit(docPages, [...annotations, next]);
      setSelectedId(next.id);
      setTool("select");
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    if (tool === "draw") {
      setDraft({
        id: crypto.randomUUID(),
        kind: "draw",
        pageId: activePage.id,
        points: [pt],
        color,
        strokeWidth: 2.5,
      });
    } else {
      setDraft({
        id: crypto.randomUUID(),
        kind: tool,
        pageId: activePage.id,
        x: pt.x,
        y: pt.y,
        width: 0,
        height: 0,
        color: tool === "highlight" ? highlightColor : tool === "redact" ? "#000000" : color,
      });
    }
  }

  function handleStagePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (dragMove.current) {
      const pt = pointerPoint(event);
      const { id: targetId, startX, startY, origX, origY } = dragMove.current;
      const dx = pt.x - startX;
      const dy = pt.y - startY;
      setAnnotations((current) =>
        current.map((ann) => {
          if (ann.id !== targetId) return ann;
          if (ann.kind === "draw") return ann;
          return {
            ...ann,
            x: Math.min(0.96, Math.max(0, origX + dx)),
            y: Math.min(0.96, Math.max(0, origY + dy)),
          };
        }),
      );
      return;
    }
    if (!draft) return;
    const pt = pointerPoint(event);
    if (draft.kind === "draw") {
      setDraft({ ...draft, points: [...draft.points, pt] });
    } else {
      setDraft({ ...draft, width: pt.x - draft.x, height: pt.y - draft.y });
    }
  }

  function handleStagePointerUp() {
    if (dragMove.current) {
      dragMove.current = null;
      return;
    }
    if (!draft) return;
    if (draft.kind === "draw") {
      if (draft.points.length >= 2) {
        commit(docPages, [...annotations, draft]);
        setSelectedId(draft.id);
      }
    } else {
      const norm: BoxAnnotation = {
        ...draft,
        x: draft.width < 0 ? draft.x + draft.width : draft.x,
        y: draft.height < 0 ? draft.y + draft.height : draft.y,
        width: Math.abs(draft.width),
        height: Math.abs(draft.height),
      };
      if (norm.width > 0.01 && norm.height > 0.01) {
        commit(docPages, [...annotations, norm]);
        setSelectedId(norm.id);
      }
    }
    setDraft(null);
  }

  function updateAnnotation(targetId: string, patch: Partial<TextAnnotation> | Partial<BoxAnnotation> | Partial<ImageAnnotation>) {
    dirtyRef.current = true;
    setAnnotations((current) =>
      current.map((ann) => (ann.id === targetId ? ({ ...ann, ...patch } as Annotation) : ann)),
    );
    setExported(null);
  }

  async function handleInsertImage(chosen: File | undefined) {
    if (!chosen || !activePage) return;
    try {
      const encoded = await encodeImageFile(chosen);
      const normWidth = 0.34;
      const aspectRatio = (encoded.height / encoded.width) * (activeVisual.width / activeVisual.height);
      const width = Math.min(0.85, normWidth);
      const height = Math.min(0.85, width * aspectRatio);
      const fittedWidth = height === 0.85 ? height / aspectRatio : width;
      const ann: ImageAnnotation = {
        id: crypto.randomUUID(),
        kind: "image",
        pageId: activePage.id,
        x: Math.max(0.04, (1 - fittedWidth) / 2),
        y: Math.max(0.04, (1 - height) / 2),
        width: fittedWidth,
        height,
        dataUrl: encoded.dataUrl,
        mime: encoded.mime,
      };
      commit(docPages, [...annotations, ann]);
      setSelectedId(ann.id);
      setTool("select");
    } catch {
      // Ignore unreadable image selections.
    }
  }

  async function handleAppendPdf(chosen: File | undefined) {
    if (!chosen) return;
    setAppendError(false);
    try {
      const bytes = new Uint8Array(await chosen.arrayBuffer());
      const problem = await editProblem(bytes);
      if (problem) {
        setAppendError(true);
        return;
      }
      const opened = await loadPdfPages(bytes);
      const sourceIndex = sources.length;
      const newEntry: PdfSourceEntry = { data: bytes, pages: opened.pages, close: opened.close };
      const addedPages: PageItem[] = opened.pages.sizes.map((_, pageIndex) => ({
        id: `extra-${sourceIndex}-${pageIndex}-${crypto.randomUUID()}`,
        source: { kind: "base", sourceIndex, pageIndex },
        rotation: 0,
        crop: zeroCrop,
      }));
      setExtraEntries((prev) => [...prev, newEntry]);
      commit([...docPages, ...addedPages], annotations);
      if (addedPages[0]) setActivePageId(addedPages[0].id);
    } catch {
      setAppendError(true);
    }
  }

  function rotatePage(delta: number) {
    if (!activePage) return;
    commit(
      docPages.map((p) => (p.id === activePage.id ? { ...p, rotation: normalizeRotation(p.rotation + delta) } : p)),
      annotations,
    );
  }

  function addBlankPage() {
    const refSize = activeVisual;
    const blank: PageItem = {
      id: `blank-${crypto.randomUUID()}`,
      source: { kind: "blank", width: refSize.width, height: refSize.height },
      rotation: 0,
      crop: zeroCrop,
    };
    const index = docPages.findIndex((p) => p.id === activePage?.id);
    const next = [...docPages];
    next.splice(index + 1, 0, blank);
    commit(next, annotations);
    setActivePageId(blank.id);
  }

  function deleteActivePage() {
    if (!activePage || docPages.length <= 1) return;
    const index = docPages.findIndex((p) => p.id === activePage.id);
    const nextPages = docPages.filter((p) => p.id !== activePage.id);
    const nextAnnotations = annotations.filter((ann) => ann.pageId !== activePage.id);
    commit(nextPages, nextAnnotations);
    setActivePageId(nextPages[Math.min(index, nextPages.length - 1)].id);
    setSelectedId(null);
  }

  function setCropEdge(edge: keyof CropMargins, raw: string) {
    if (!activePage) return;
    const value = Math.max(0, Number.parseInt(raw, 10) || 0);
    const nextCrop = clampCrop({ ...activePage.crop, [edge]: value }, activeVisual.width, activeVisual.height);
    commit(
      docPages.map((p) => (p.id === activePage.id ? { ...p, crop: nextCrop } : p)),
      annotations,
    );
  }

  function applyCropAll() {
    if (!activePage) return;
    commit(
      docPages.map((p) => ({ ...p, crop: { ...activePage.crop } })),
      annotations,
    );
  }

  function resetCrop() {
    if (!activePage) return;
    commit(
      docPages.map((p) => (p.id === activePage.id ? { ...p, crop: zeroCrop } : p)),
      annotations,
    );
  }

  async function handleExport() {
    setExporting(true);
    setExportFailed(false);
    try {
      const bytes = await exportEditedPdf({
        baseBytes: data,
        extraSources: extraEntries.map((entry) => entry.data),
        pages: docPages,
        annotations,
        meta,
        flattenPage: (item, pageAnns) => renderFlattenedPage(sources, item, pageAnns),
      });
      const outName = pdfName(file.name, t.suffix);
      const outFile = new File([pdfBlob(bytes)], outName, { type: "application/pdf" });
      saveBlob(outFile, outName);
      setExported({ file: outFile, size: bytes.length });
    } catch {
      setExportFailed(true);
    } finally {
      setExporting(false);
    }
  }

  const renderedBoxes: (BoxAnnotation | DrawAnnotation)[] = [
    ...pageAnnotations.filter((ann): ann is BoxAnnotation | DrawAnnotation => ann.kind !== "text" && ann.kind !== "image"),
    ...(draft ? [draft as BoxAnnotation | DrawAnnotation] : []),
  ];
  const activeCrop = activePage ? clampCrop(activePage.crop, activeVisual.width, activeVisual.height) : zeroCrop;
  const toolButtons: { id: EditorTool; label: string; icon: typeof MousePointer2Icon }[] = [
    { id: "select", label: t.tools.select, icon: MousePointer2Icon },
    { id: "text", label: t.tools.text, icon: TypeIcon },
    { id: "highlight", label: t.tools.highlight, icon: HighlighterIcon },
    { id: "redact", label: t.tools.redact, icon: EraserIcon },
    { id: "rect", label: t.tools.rect, icon: SquareIcon },
    { id: "draw", label: t.tools.draw, icon: PenToolIcon },
  ];

  const palette = tool === "highlight" ? highlightColors : colors;
  const activeColor = tool === "highlight" ? highlightColor : color;

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
      <PdfHeader
        lang={lang}
        file={file}
        onFiles={onFiles}
        meta={`${t.pages(docPages.length)} · ${formatBytes(file.size, locale)}`}
      />
      <MemoryWarning neededMb={Math.max(90, Math.round((file.size / 1048576) * 4))} />
      {noticeOpen && (
        <div className="flex items-start gap-2.5 rounded-xl border border-brand/25 bg-brand/8 px-3.5 py-2.5 text-[13px] leading-snug">
          <ShieldAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
          <p className="min-w-0 flex-1 text-pretty text-muted-foreground">{t.redactionNote}</p>
          <button
            type="button"
            aria-label={t.dismiss}
            onClick={() => setNoticeOpen(false)}
            className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2">
        <div role="toolbar" aria-label={t.toolbar} className="flex flex-wrap items-center gap-1">
          {toolButtons.map(({ id: toolId, label, icon: Icon }) => (
            <Button
              key={toolId}
              variant={tool === toolId ? "default" : "ghost"}
              size="sm"
              aria-pressed={tool === toolId}
              onClick={() => setTool(toolId)}
              className="gap-1.5"
            >
              <Icon className="size-4" />
              <span className="max-sm:hidden">{label}</span>
            </Button>
          ))}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => imageInputRef.current?.click()}
            className="gap-1.5"
          >
            <ImagePlusIcon className="size-4" />
            <span className="max-sm:hidden">{t.tools.image}</span>
          </Button>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label={t.tools.image}
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              event.target.value = "";
              void handleInsertImage(chosen);
            }}
            className="hidden"
          />
        </div>

        {(tool === "text" || tool === "highlight" || tool === "rect" || tool === "draw") && (
          <div className="flex items-center gap-1.5 border-l pl-2">
            {palette.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={swatch}
                aria-pressed={activeColor === swatch}
                onClick={() => (tool === "highlight" ? setHighlightColor(swatch) : setColor(swatch))}
                className={cn(
                  "size-5 rounded-full border transition-transform",
                  activeColor === swatch ? "scale-110 ring-2 ring-foreground ring-offset-1" : "hover:scale-105",
                )}
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>
        )}

        {tool === "text" && (
          <div className="flex items-center gap-2 border-l pl-2 text-xs">
            <Input
              type="number"
              min={8}
              max={48}
              aria-label={t.fontSize}
              value={String(fontSize)}
              onChange={(event) => setFontSize(Math.max(8, Math.min(48, Number(event.target.value) || 14)))}
              className="h-7 w-16 tabular-nums"
            />
            <Label className="flex items-center gap-1.5 font-normal">
              <Checkbox checked={coverText} onCheckedChange={(checked) => setCoverText(checked === true)} />
              {t.coverBackground}
            </Label>
          </div>
        )}

        <div className="ml-auto flex flex-wrap items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label={t.undo} disabled={history.length === 0} onClick={undo}>
            <Undo2Icon />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={t.redo} disabled={future.length === 0} onClick={redo}>
            <Redo2Icon />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t.zoomOut}
            disabled={zoom <= 0.6}
            onClick={() => setZoom((z) => Math.max(0.6, Math.round((z - 0.15) * 100) / 100))}
          >
            <ZoomOutIcon />
          </Button>
          <span className="min-w-11 text-center text-xs text-muted-foreground tabular-nums">{Math.round(zoom * 100)}%</span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t.zoomIn}
            disabled={zoom >= 1.75}
            onClick={() => setZoom((z) => Math.min(1.75, Math.round((z + 0.15) * 100) / 100))}
          >
            <ZoomInIcon />
          </Button>
          <Button size="sm" disabled={exporting} onClick={handleExport} className="ml-1 gap-1.5">
            <DownloadIcon />
            {exporting ? t.exporting : t.export}
          </Button>
        </div>
      </div>

      {/* Selected annotation quick bar */}
      {selected && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-muted/50 px-3 py-2 text-sm">
          {selected.kind === "text" && (
            <>
              <Input
                aria-label={t.tools.text}
                value={selected.text}
                onChange={(event) => updateAnnotation(selected.id, { text: event.target.value })}
                className="h-8 min-w-44 flex-1 bg-card"
              />
              <Input
                type="number"
                min={8}
                max={48}
                aria-label={t.fontSize}
                value={String(selected.size)}
                onChange={(event) =>
                  updateAnnotation(selected.id, { size: Math.max(8, Math.min(48, Number(event.target.value) || 14)) })
                }
                className="h-8 w-16 bg-card tabular-nums"
              />
              <Label className="flex items-center gap-1.5 text-xs font-normal">
                <Checkbox
                  checked={selected.cover}
                  onCheckedChange={(checked) => updateAnnotation(selected.id, { cover: checked === true })}
                />
                {t.coverBackground}
              </Label>
            </>
          )}
          {selected.kind === "image" && (
            <div className="flex items-center gap-3">
              <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">{t.imageSize}</span>
              <Slider
                aria-label={t.imageSize}
                min={8}
                max={90}
                value={[Math.round(selected.width * 100)]}
                onValueChange={(val) => {
                  const pct = (Array.isArray(val) ? val[0] : val) / 100;
                  const ratio = selected.height / Math.max(0.01, selected.width);
                  const nextHeight = Math.min(0.95, pct * ratio);
                  const nextWidth = nextHeight / ratio;
                  updateAnnotation(selected.id, {
                    width: nextWidth,
                    height: nextHeight,
                    x: Math.min(selected.x, Math.max(0, 1 - nextWidth)),
                    y: Math.min(selected.y, Math.max(0, 1 - nextHeight)),
                  });
                }}
                className="w-36"
              />
              <span className="text-xs text-muted-foreground tabular-nums">{Math.round(selected.width * 100)}%</span>
            </div>
          )}
          <Button variant="destructive" size="sm" onClick={deleteSelected} className="ml-auto gap-1.5">
            <Trash2Icon />
            {t.deleteItem}
          </Button>
        </div>
      )}

      {/* 3-column Studio */}
      <div className="grid gap-4 lg:grid-cols-[9.5rem_minmax(0,1fr)_15.5rem]">
        {/* Left: Pages rail */}
        <aside className="flex flex-col gap-2 rounded-xl border bg-side/50 p-2.5 lg:max-h-[44rem]">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">{t.pages(docPages.length)}</span>
            <Button variant="ghost" size="icon-xs" aria-label={t.addBlank} title={t.addBlank} onClick={addBlankPage}>
              <FilePlus2Icon />
            </Button>
          </div>
          <ul className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin] lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden">
            {docPages.map((page, index) => {
              const active = page.id === activePage?.id;
              const pageAnns = annotations.filter((ann) => ann.pageId === page.id);
              return (
                <li key={page.id} className="shrink-0">
                  <button
                    type="button"
                    aria-current={active ? "true" : undefined}
                    onClick={() => {
                      setActivePageId(page.id);
                      setSelectedId(null);
                    }}
                    className={cn(
                      "flex w-20 flex-col items-center gap-1 rounded-lg border p-1.5 transition-colors lg:w-full",
                      active ? "border-foreground bg-card shadow-xs" : "border-transparent hover:bg-card/70",
                    )}
                  >
                    <div className="w-full">
                      {page.source.kind === "base" && sources[page.source.sourceIndex ?? 0] ? (
                        <PageThumbnail
                          pages={sources[page.source.sourceIndex ?? 0].pages}
                          index={page.source.pageIndex}
                          rotation={page.rotation}
                        />
                      ) : (
                        <div
                          className="w-full rounded-sm border bg-white"
                          style={{
                            aspectRatio:
                              page.source.kind === "blank" ? page.source.width / page.source.height : 595 / 842,
                          }}
                        />
                      )}
                    </div>
                    <span className="flex items-center gap-1 text-[11.5px] text-muted-foreground tabular-nums">
                      <span>{index + 1}</span>
                      {pageAnns.length > 0 && <span className="size-1.5 rounded-full bg-brand" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-auto grid gap-1.5">
            <Button variant="outline" size="sm" onClick={addBlankPage} className="w-full gap-1.5 text-xs">
              <FilePlus2Icon />
              {t.addBlank}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => appendPdfInputRef.current?.click()}
              className="w-full gap-1.5 text-xs"
            >
              <FileUpIcon />
              {t.addPdf}
            </Button>
            <input
              ref={appendPdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              aria-label={t.addPdf}
              onChange={(event) => {
                const chosen = event.target.files?.[0];
                event.target.value = "";
                void handleAppendPdf(chosen);
              }}
              className="hidden"
            />
            {appendError && (
              <p role="alert" className="text-[11px] leading-snug text-destructive">
                {t.appendError}
              </p>
            )}
          </div>
        </aside>

        {/* Center: Interactive Canvas */}
        <div className="flex min-h-[28rem] items-start justify-center overflow-auto rounded-xl border bg-muted/60 p-4 sm:p-6 lg:max-h-[44rem]">
          {activePage && (
            <div
              ref={stageRef}
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerCancel={handleStagePointerUp}
              style={{
                width: Math.round(560 * zoom),
                aspectRatio: `${activeVisual.width} / ${activeVisual.height}`,
              }}
              className={cn(
                "relative shrink-0 overflow-hidden rounded-xs border bg-white shadow-md select-none touch-none",
                tool === "select" ? "cursor-default" : tool === "text" ? "cursor-text" : "cursor-crosshair",
              )}
            >
              {activePage.source.kind === "base" && previewUrl && (
                <img
                  src={previewUrl}
                  alt=""
                  draggable={false}
                  className="pointer-events-none absolute top-1/2 left-1/2 max-w-none"
                  style={{
                    width: normalizeRotation(activePage.rotation) % 180 !== 0 ? `${(activeVisual.height / activeVisual.width) * 100}%` : "100%",
                    height: normalizeRotation(activePage.rotation) % 180 !== 0 ? `${(activeVisual.width / activeVisual.height) * 100}%` : "100%",
                    transform: `translate(-50%, -50%) rotate(${activePage.rotation}deg)`,
                  }}
                />
              )}

              {/* Crop preview overlay */}
              {(activeCrop.top > 0 || activeCrop.right > 0 || activeCrop.bottom > 0 || activeCrop.left > 0) && (
                <div aria-hidden className="pointer-events-none absolute inset-0">
                  <div className="absolute inset-x-0 top-0 bg-black/25" style={{ height: `${(activeCrop.top / activeVisual.height) * 100}%` }} />
                  <div className="absolute inset-x-0 bottom-0 bg-black/25" style={{ height: `${(activeCrop.bottom / activeVisual.height) * 100}%` }} />
                  <div className="absolute inset-y-0 left-0 bg-black/25" style={{ width: `${(activeCrop.left / activeVisual.width) * 100}%` }} />
                  <div className="absolute inset-y-0 right-0 bg-black/25" style={{ width: `${(activeCrop.right / activeVisual.width) * 100}%` }} />
                </div>
              )}

              {/* Vector boxes & freehand SVG overlay */}
              <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full">
                {renderedBoxes.map((ann) => {
                  if (ann.kind === "draw") {
                    const points = ann.points.map((p) => `${p.x * 1000},${p.y * 1000}`).join(" ");
                    return (
                      <polyline
                        key={ann.id}
                        points={points}
                        fill="none"
                        stroke={ann.color}
                        strokeWidth={ann.strokeWidth * 1.8}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    );
                  }
                  const x = (ann.width < 0 ? ann.x + ann.width : ann.x) * 1000;
                  const y = (ann.height < 0 ? ann.y + ann.height : ann.y) * 1000;
                  const w = Math.abs(ann.width) * 1000;
                  const h = Math.abs(ann.height) * 1000;
                  if (ann.kind === "highlight") {
                    return <rect key={ann.id} x={x} y={y} width={w} height={h} fill={ann.color} fillOpacity={0.35} />;
                  }
                  if (ann.kind === "redact") {
                    return <rect key={ann.id} x={x} y={y} width={w} height={h} fill="#000000" />;
                  }
                  return <rect key={ann.id} x={x} y={y} width={w} height={h} fill="none" stroke={ann.color} strokeWidth={3} />;
                })}
              </svg>

              {/* Interactive handles for selecting/moving existing annotations */}
              {tool === "select" &&
                pageAnnotations.map((ann) => {
                  const isSelected = ann.id === selectedId;
                  if (ann.kind === "draw") {
                    const xs = ann.points.map((p) => p.x);
                    const ys = ann.points.map((p) => p.y);
                    const minX = Math.min(...xs);
                    const minY = Math.min(...ys);
                    const maxX = Math.max(...xs);
                    const maxY = Math.max(...ys);
                    return (
                      <button
                        key={ann.id}
                        type="button"
                        aria-label={t.tools.draw}
                        onPointerDown={(event) => {
                          event.stopPropagation();
                          setSelectedId(ann.id);
                        }}
                        style={{
                          left: `${minX * 100}%`,
                          top: `${minY * 100}%`,
                          width: `${Math.max(2, (maxX - minX) * 100)}%`,
                          height: `${Math.max(2, (maxY - minY) * 100)}%`,
                        }}
                        className={cn(
                          "absolute rounded-xs",
                          isSelected ? "ring-2 ring-brand" : "hover:ring-1 hover:ring-foreground/30",
                        )}
                      />
                    );
                  }
                  if (ann.kind === "text" || ann.kind === "image") return null;
                  return (
                    <button
                      key={ann.id}
                      type="button"
                      aria-label={t.tools[ann.kind]}
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        setSelectedId(ann.id);
                        const pt = pointerPoint(event as unknown as ReactPointerEvent<HTMLDivElement>);
                        dragMove.current = { id: ann.id, startX: pt.x, startY: pt.y, origX: ann.x, origY: ann.y };
                      }}
                      style={{
                        left: `${ann.x * 100}%`,
                        top: `${ann.y * 100}%`,
                        width: `${ann.width * 100}%`,
                        height: `${ann.height * 100}%`,
                      }}
                      className={cn(
                        "absolute cursor-move rounded-xs",
                        isSelected ? "ring-2 ring-brand" : "hover:ring-1 hover:ring-foreground/30",
                      )}
                    />
                  );
                })}

              {/* Image / signature annotations */}
              {pageAnnotations
                .filter((ann): ann is ImageAnnotation => ann.kind === "image")
                .map((ann) => {
                  const isSelected = ann.id === selectedId;
                  return (
                    <button
                      key={ann.id}
                      type="button"
                      aria-label={t.tools.image}
                      onPointerDown={(event) => {
                        if (tool !== "select") return;
                        event.stopPropagation();
                        setSelectedId(ann.id);
                        const pt = pointerPoint(event as unknown as ReactPointerEvent<HTMLDivElement>);
                        dragMove.current = { id: ann.id, startX: pt.x, startY: pt.y, origX: ann.x, origY: ann.y };
                      }}
                      style={{
                        left: `${ann.x * 100}%`,
                        top: `${ann.y * 100}%`,
                        width: `${ann.width * 100}%`,
                        height: `${ann.height * 100}%`,
                      }}
                      className={cn(
                        "absolute cursor-move overflow-hidden rounded-xs",
                        isSelected ? "ring-2 ring-brand" : "hover:ring-1 hover:ring-foreground/30",
                      )}
                    >
                      <img src={ann.dataUrl} alt="" draggable={false} className="pointer-events-none size-full object-contain" />
                    </button>
                  );
                })}

              {/* Text annotations */}
              {pageAnnotations
                .filter((ann): ann is TextAnnotation => ann.kind === "text")
                .map((ann) => {
                  const isSelected = ann.id === selectedId;
                  const scaleFactor = (560 * zoom) / activeVisual.width;
                  return (
                    <button
                      key={ann.id}
                      type="button"
                      onPointerDown={(event) => {
                        if (tool !== "select") return;
                        event.stopPropagation();
                        setSelectedId(ann.id);
                        const pt = pointerPoint(event as unknown as ReactPointerEvent<HTMLDivElement>);
                        dragMove.current = { id: ann.id, startX: pt.x, startY: pt.y, origX: ann.x, origY: ann.y };
                      }}
                      style={{
                        left: `${ann.x * 100}%`,
                        top: `${ann.y * 100}%`,
                        fontSize: `${Math.max(9, ann.size * scaleFactor)}px`,
                        color: ann.color,
                        lineHeight: 1.25,
                      }}
                      className={cn(
                        "absolute max-w-[90%] cursor-move rounded-xs px-1 text-left whitespace-pre-wrap",
                        ann.cover && "bg-white",
                        isSelected ? "ring-2 ring-brand" : "hover:ring-1 hover:ring-foreground/30",
                      )}
                    >
                      {ann.text}
                    </button>
                  );
                })}
            </div>
          )}
        </div>

        {/* Right: Inspector */}
        <aside className="flex flex-col gap-5 rounded-xl border bg-card p-3.5 text-sm">
          {activePage && (
            <div className="grid gap-3">
              <div className="flex items-baseline justify-between">
                <span className="font-medium">
                  {t.pageOf(docPages.findIndex((p) => p.id === activePage.id) + 1, docPages.length)}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {ptToMm(activeVisual.width)} × {ptToMm(activeVisual.height)} mm
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button variant="outline" size="sm" onClick={() => rotatePage(-90)} className="flex-1 gap-1">
                  <RotateCcwIcon className="size-3.5" />
                  -90°
                </Button>
                <Button variant="outline" size="sm" onClick={() => rotatePage(90)} className="flex-1 gap-1">
                  <RotateCwIcon className="size-3.5" />
                  +90°
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.deletePage}
                  title={t.deletePage}
                  disabled={docPages.length <= 1}
                  onClick={deleteActivePage}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2Icon />
                </Button>
              </div>
            </div>
          )}

          {/* CropBox */}
          {activePage && (
            <div className="grid gap-2.5 border-t pt-4">
              <span className="text-xs font-medium text-muted-foreground">{t.cropTitle}</span>
              <div className="grid grid-cols-2 gap-2">
                {(["top", "bottom", "left", "right"] as const).map((edge) => (
                  <div key={edge} className="grid gap-1">
                    <Label htmlFor={`${id}-crop-${edge}`} className="text-xs font-normal text-muted-foreground">
                      {t.crop[edge]}
                    </Label>
                    <Input
                      id={`${id}-crop-${edge}`}
                      type="number"
                      min={0}
                      max={400}
                      value={String(activePage.crop[edge])}
                      onChange={(event) => setCropEdge(edge, event.target.value)}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                ))}
              </div>
              <div className="flex gap-1.5">
                <Button variant="outline" size="xs" onClick={applyCropAll} className="flex-1">
                  {t.applyAll}
                </Button>
                <Button variant="ghost" size="xs" onClick={resetCrop}>
                  {t.reset}
                </Button>
              </div>
            </div>
          )}

          {/* Metadata */}
          <details className="border-t pt-4">
            <summary className="cursor-pointer text-xs font-medium text-muted-foreground select-none">{t.metadata}</summary>
            <div className="mt-3 grid gap-2.5">
              {(["title", "author", "subject", "keywords"] as const).map((field) => (
                <div key={field} className="grid gap-1">
                  <Label htmlFor={`${id}-meta-${field}`} className="text-xs font-normal text-muted-foreground">
                    {t.metaFields[field]}
                  </Label>
                  <Input
                    id={`${id}-meta-${field}`}
                    value={meta[field]}
                    onChange={(event) => {
                      dirtyRef.current = true;
                      setMeta((prev) => ({ ...prev, [field]: event.target.value }));
                      setExported(null);
                    }}
                    className="h-8 text-xs"
                  />
                </div>
              ))}
              <Button
                variant="outline"
                size="xs"
                onClick={() => {
                  commit(docPages, annotations, emptyMeta);
                }}
              >
                {t.clearMeta}
              </Button>
            </div>
          </details>
        </aside>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <p aria-live="polite">
          {exportFailed ? (
            <span className="text-destructive">{t.failed}</span>
          ) : exported ? (
            t.done(docPages.length, formatBytes(exported.size, locale))
          ) : null}
        </p>
        {draftSaved && <span className="text-xs text-muted-foreground">{t.draftSaved}</span>}
      </div>
      {exported && <ContinueWith files={() => [exported.file]} />}
    </div>
  );
}
