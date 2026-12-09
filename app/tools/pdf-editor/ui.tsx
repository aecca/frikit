import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { FileDrop } from "~/components/file-drop";
import { HistoryIcon } from "~/components/icons";
import { MemoryWarning } from "~/components/memory-warning";
import { type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { PdfLoading } from "~/components/pdf-workspace";
import { Button } from "~/components/ui/button";
import { Working } from "~/components/working";
import { Canvas, Panel, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import type { Point } from "~/lib/geometry";
import { handOff } from "~/lib/handoff";
import { useEngineProgress, usePdfEngine } from "~/lib/mupdf/engine";
import type { PageLines } from "~/lib/mupdf/lines";
import { useNumberLocale } from "~/lib/numbers";
import { afterPaint, useSlow } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import { editProblem, pdfBlob, pdfName } from "~/lib/pdf-edit";
import { loadPdfPages } from "~/lib/pdf-pages";
import { toolById, toolHref } from "~/lib/registry";
import { FileBar, PageRail, PageStage } from "./canvas";
import {
  addAnnotation,
  type AnnotationChange,
  appendPages,
  blankPage,
  changeAnnotation,
  changePage,
  copyOf,
  cropEveryPage,
  currentOutcome,
  type Doc,
  defaultStyle,
  dropEmpty,
  initialDoc,
  insertPageAfter,
  type Look,
  type Mode,
  newImage,
  newMark,
  newSignature,
  type Outcome,
  placeAnnotation,
  removeAnnotation,
  removePage,
  restyle,
  restyled,
  rotatePage,
  setMeta,
  shifted,
  sourcePages,
  textAt,
  toolLook,
  useDocHistory,
  zoomSteps,
} from "./document";
import { clearDraft, loadDraft, saveDraft, type SavedDraft } from "./draft";
import { editOf, uneditedLines, uprightTurn, type ViewLine, viewLines } from "./edits";
import { type FormFieldValues, type PdfFormField, readPdfFormFields } from "./form";
import { labelFields, pageWords } from "./labels";
import {
  type Annotation,
  clampCrop,
  type CropMargins,
  type EditorTool,
  emptyMeta,
  exportEditedPdf,
  needsRedaction,
  type PageItem,
  type PdfMeta,
  readPdfMeta,
  type ShapeKind,
  type TextAnnotation,
  zeroCrop,
} from "./logic";
import { CropOptions, ExportResult, FormOptions, ItemOptions, MetaOptions, PageOptions, ToolOptions } from "./panel";
import { encodeImage, pageSize, type SourcePages } from "./raster";
import { SignatureDialog, useEditorSignature } from "./signature";
import { EditorBar, imageKey, type MarkTool, type PageText, type Reading, toolKeys } from "./toolbar";

type Source = { id: string; file: File; draft?: SavedDraft };
type Extra = { data: Uint8Array; pages?: PdfPages | null };
type Shortcut = "undo" | "redo" | "remove" | "clear" | "duplicate" | "copy" | "paste" | "edit" | "image" | { tool: EditorTool } | { nudge: Point };
type EditorProps = { lang: Lang; file: File; data: Uint8Array; pages: PdfPages; draft?: SavedDraft; onFiles: (files: File[]) => void };
type Autosave = { name: string; data: Uint8Array; extras: Extra[]; doc: Doc; original: PdfMeta | null; touched: boolean };
type Typing = { id: string; fresh: TextAnnotation | null; started: boolean };
type EditorModel = ReturnType<typeof useEditor>;
type Engine = ReturnType<typeof usePdfEngine>;
type Read = { key: string; found: PageLines | null };

const nudges = new Map<string, Point>([
  ["ArrowLeft", { x: -1, y: 0 }],
  ["ArrowRight", { x: 1, y: 0 }],
  ["ArrowUp", { x: 0, y: -1 }],
  ["ArrowDown", { x: 0, y: 1 }],
]);

const commands = new Map<string, Shortcut>([
  ["d", "duplicate"],
  ["c", "copy"],
  ["v", "paste"],
]);

function shortcutOf(event: KeyboardEvent): Shortcut | null {
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest("input, textarea, select, [contenteditable='true'], [role='slider'], [role='dialog']")) return null;
  const key = event.key.toLowerCase();
  const onItem = !target || target === document.body || Boolean(target.closest("[data-annotation]"));
  if (event.metaKey || event.ctrlKey) {
    if (event.altKey) return null;
    if (key === "z") return event.shiftKey ? "redo" : "undo";
    if (key === "y") return "redo";
    const command = commands.get(key);
    return command && onItem && !event.shiftKey ? command : null;
  }
  if (event.altKey) return null;
  if (key === "delete" || key === "backspace") return "remove";
  if (key === "escape") return "clear";
  if (key === "enter") return onItem ? "edit" : null;
  const nudge = nudges.get(event.key);
  if (nudge) return onItem ? { nudge: { x: nudge.x * (event.shiftKey ? 10 : 1), y: nudge.y * (event.shiftKey ? 10 : 1) } } : null;
  if (event.shiftKey || event.repeat) return null;
  if (key === imageKey) return "image";
  const tool = toolKeys.get(key);
  return tool ? { tool } : null;
}

function today(locale: string) {
  return new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date());
}

async function openAll(list: Uint8Array[]) {
  const settled = await Promise.allSettled(list.map((data) => loadPdfPages(data)));
  return {
    pages: settled.map((result) => (result.status === "fulfilled" ? result.value.pages : null)),
    close() {
      for (const result of settled) if (result.status === "fulfilled") result.value.close();
    },
  };
}

function useShortcuts(run: (shortcut: Shortcut) => boolean) {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const shortcut = shortcutOf(event);
    if (shortcut && run(shortcut)) event.preventDefault();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}

function useFormFields(data: Uint8Array, document: PDFDocumentProxy) {
  const [fields, setFields] = useState<PdfFormField[]>([]);

  useEffect(() => {
    let active = true;
    readPdfFormFields(data)
      .then((read) => labelFields(read, (page) => pageWords(document, page)))
      .then(
        (read) => {
          if (active) setFields(read);
        },
        () => {
          if (active) setFields([]);
        },
      );
    return () => {
      active = false;
    };
  }, [data, document]);

  return fields;
}

function useOriginalMeta(data: Uint8Array, skip: boolean) {
  const [meta, setMeta] = useState<PdfMeta | null>(null);

  useEffect(() => {
    if (skip) return;
    let active = true;
    readPdfMeta(data).then(
      (read) => {
        if (active) setMeta(read);
      },
      () => {
        if (active) setMeta(emptyMeta);
      },
    );
    return () => {
      active = false;
    };
  }, [data, skip]);

  return meta;
}

function useAutosave({ name, data, extras, doc, original, touched }: Autosave, restored: boolean) {
  const [saved, setSaved] = useState(restored);

  useEffect(() => {
    const meta = doc.meta ?? original;
    if (!touched || !meta) return;
    const timer = setTimeout(() => {
      const draft = { savedAt: Date.now(), fileName: name, baseBytes: data, extraSources: extras.map((extra) => extra.data), ...doc, meta };
      saveDraft(draft).then((ok) => {
        if (ok) setSaved(true);
      }, () => undefined);
    }, 1000);
    return () => clearTimeout(timer);
  }, [name, data, extras, doc, original, touched]);

  return saved;
}

function useExtraSources(draft?: SavedDraft) {
  const [extras, setExtras] = useState<Extra[]>(() => (draft?.extraSources ?? []).map((data) => ({ data })));
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(false);
  const next = useRef((draft?.extraSources.length ?? 0) + 1);
  const closers = useRef<(() => void)[]>([]);

  useEffect(() => {
    const list = draft?.extraSources ?? [];
    if (list.length === 0) return;
    let closed = false;
    let close = () => {};
    openAll(list).then((opened) => {
      close = opened.close;
      if (closed) return close();
      setExtras((current) => current.map((extra, index) => ({ ...extra, pages: opened.pages[index] ?? extra.pages })));
    }, () => undefined);
    return () => {
      closed = true;
      close();
    };
  }, [draft]);

  useEffect(() => {
    const list = closers.current;
    return () => {
      for (const close of list) close();
    };
  }, []);

  async function add(file: File): Promise<PageItem[]> {
    setAdding(true);
    setFailed(false);
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      if (await editProblem(data)) throw new Error("Unreadable PDF");
      const opened = await loadPdfPages(data);
      closers.current.push(opened.close);
      const source = next.current;
      next.current += 1;
      setExtras((current) => [...current, { data, pages: opened.pages }]);
      return sourcePages(source, opened.pages.sizes.length);
    } catch {
      setFailed(true);
      return [];
    } finally {
      setAdding(false);
    }
  }

  return { extras, ready: extras.every((extra) => extra.pages !== undefined), adding, failed, add };
}

function sourceBytes(page: PageItem, data: Uint8Array, extras: Extra[]) {
  if (page.source.kind !== "base") return null;
  const index = page.source.sourceIndex ?? 0;
  return index === 0 ? data : (extras[index - 1]?.data ?? null);
}

function usePageLines(engine: Engine, page: PageItem, data: Uint8Array, extras: Extra[], wanted: boolean) {
  const [read, setRead] = useState<Read[]>([]);
  const [attempt, setAttempt] = useState(0);
  const asked = useRef(new Set<string>());
  const key = page.source.kind === "base" ? `${page.source.sourceIndex ?? 0}:${page.source.pageIndex}` : null;
  const ready = engine.model.state === "ready";
  const found = read.find((item) => item.key === key);

  const ask = useEffectEvent((key: string) => {
    const pdf = engine.engine.current;
    const bytes = sourceBytes(page, data, extras);
    if (!pdf || !bytes || page.source.kind !== "base" || asked.current.has(key)) return;
    asked.current.add(key);
    const keep = (lines: PageLines | null) => setRead((current) => [...current.filter((item) => item.key !== key), { key, found: lines }]);
    pdf.lines(pdfBlob(bytes), page.source.pageIndex).then(keep, () => {
      asked.current.delete(key);
      keep(null);
    });
  });

  useEffect(() => {
    if (wanted && ready && key) ask(key);
  }, [wanted, ready, key, attempt]);

  function readingOf(lines: number): Reading {
    if (!key) return "empty";
    if (engine.model.state === "failed" || found?.found === null) return "failed";
    if (!found?.found) return "loading";
    if (found.found.scanned) return "scanned";
    if (lines > 0) return "ready";
    return found.found.lines.length > 0 ? "turned" : "empty";
  }

  return {
    found: found?.found ?? null,
    readingOf,
    retry() {
      if (engine.model.state === "failed") engine.retry();
      setRead((current) => current.filter((item) => item.key !== key));
      setAttempt((current) => current + 1);
    },
  };
}

function useView(doc: Doc) {
  const [activeId, setActiveId] = useState("");
  const [tool, setTool] = useState<EditorTool>("select");
  const [shape, setShape] = useState<ShapeKind>("rect");
  const [mark, setMark] = useState<MarkTool>("check");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(() => zoomSteps.indexOf(1));
  const active = doc.pages.find((page) => page.id === activeId) ?? doc.pages[0];
  const selected = doc.annotations.find((annotation) => annotation.id === selectedId && annotation.pageId === active.id);

  return {
    active,
    selected,
    tool,
    shape,
    mark,
    zoom,
    setZoom,
    setShape,
    setMark,
    show(id: string) {
      setActiveId(id);
      setSelectedId(null);
    },
    choose(next: EditorTool) {
      setTool(next);
      setSelectedId(null);
    },
    select(id: string | null) {
      setSelectedId(id);
    },
    created(annotation: Annotation) {
      setSelectedId(annotation.id);
      if (annotation.kind === "image") setTool("select");
    },
  };
}

function useTyping(history: ReturnType<typeof useDocHistory>, select: (id: string | null) => void) {
  const [typing, setTyping] = useState<Typing | null>(null);
  const live = useRef<Typing | null>(null);
  const { doc } = history;
  const found = typing && !typing.fresh ? doc.annotations.find((annotation) => annotation.id === typing.id) : undefined;
  const shown = typing?.fresh ?? (found?.kind === "text" ? found : null);

  function put(next: Typing | null) {
    live.current = next;
    setTyping(next);
  }

  function finish() {
    const current = live.current;
    if (!current) return;
    put(null);
    if (current.fresh) return;
    history.apply(dropEmpty(current.id), current.started ? "patch" : "commit");
    const item = doc.annotations.find((annotation) => annotation.id === current.id);
    if (item?.kind === "text" && !item.text.trim()) select(null);
  }

  return {
    shown,
    id: typing?.id ?? null,
    fresh: typing?.fresh ?? null,
    finish,
    stop() {
      put(null);
    },
    start(fresh: TextAnnotation) {
      finish();
      put({ id: fresh.id, fresh, started: false });
      select(null);
    },
    edit(id: string) {
      if (live.current?.id === id) return;
      finish();
      put({ id, fresh: null, started: false });
      select(id);
    },
    type(text: string) {
      const current = live.current;
      if (!current) return;
      if (current.fresh) {
        const added = { ...current.fresh, text };
        history.commit(addAnnotation(added));
        put({ id: added.id, fresh: null, started: true });
        select(added.id);
        return;
      }
      history.apply(changeAnnotation(current.id, { text }), current.started ? "patch" : "commit");
      if (!current.started) put({ ...current, started: true });
    },
    restyle(change: Partial<Look>) {
      const current = live.current;
      if (!current) return;
      if (!current.fresh) {
        put({ ...current, started: false });
        return;
      }
      const next = restyled(current.fresh, change);
      if (next.kind !== "text") return;
      if (!next.edit) {
        put({ ...current, fresh: next });
        return;
      }
      history.commit(addAnnotation(next));
      put({ id: next.id, fresh: null, started: false });
      select(next.id);
    },
  };
}

function useEditor({ lang, file, data, pages, draft }: EditorProps) {
  const t = useMessages().tools["pdf-editor"].ui;
  const navigate = useNavigate();
  const locale = useNumberLocale(lang);
  const history = useDocHistory(() => initialDoc(pages.sizes, draft), Boolean(draft));
  const { doc } = history;
  const view = useView(doc);
  const typing = useTyping(history, view.select);
  const { extras, ready, adding, failed, add: addSource } = useExtraSources(draft);
  const original = useOriginalMeta(data, Boolean(draft));
  const formFields = useFormFields(data, pages.document);
  const [formValues, setFormValues] = useState<FormFieldValues>({});
  const [flattenForm, setFlattenForm] = useState(false);
  const redacting = needsRedaction(doc.pages, doc.annotations);
  const engine = usePdfEngine(redacting || view.tool === "edit");
  const engineProgress = useEngineProgress(engine);
  const saved = useAutosave({ name: file.name, data, extras, doc, original, touched: history.touched }, Boolean(draft));
  const [style, setStyle] = useState(defaultStyle);
  const [outcome, setOutcome] = useState<Outcome>({ status: "idle" });
  const [signing, setSigning] = useState(false);
  const signature = useEditorSignature();
  const clipboard = useRef<Annotation | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const sources: SourcePages = [pages, ...extras.map((extra) => extra.pages ?? undefined)];
  const extraBytes = extras.reduce((total, extra) => total + extra.data.byteLength, 0);
  const { active, selected } = view;
  const size = pageSize(active, sources);
  const apart = { x: 10 / size.width, y: 10 / size.height };
  const text = usePageLines(engine, active, data, extras, view.tool === "edit");
  const fresh = typing.fresh?.edit && typing.fresh.pageId === active.id ? typing.fresh : null;
  const item = selected ?? fresh ?? undefined;
  const shownLines = text.found ? viewLines(text.found, active.rotation) : [];
  const onPage = doc.annotations.filter((annotation) => annotation.pageId === active.id);

  function add(annotation: Annotation) {
    history.commit(addAnnotation(annotation));
    view.created(annotation);
  }

  function settle(id: string) {
    if (typing.id === id) typing.stop();
    else typing.finish();
  }

  function remove() {
    if (!item) return;
    settle(item.id);
    if (item.kind !== "text" || !item.edit) history.commit(removeAnnotation(item.id));
    else if (!selected) history.commit(addAnnotation({ ...item, text: "" }));
    else if (item.text) history.commit(changeAnnotation(item.id, { text: "" }));
    view.select(null);
  }

  function restore() {
    if (!item) return;
    settle(item.id);
    if (selected) history.commit(removeAnnotation(item.id));
    view.select(null);
  }

  function editLine(line: ViewLine) {
    typing.start(editOf(line, active.id, size));
  }

  function toOcr() {
    const bytes = sourceBytes(active, data, extras);
    if (!bytes) return;
    handOff([bytes === data ? file : new File([pdfBlob(bytes)], file.name, { type: "application/pdf" })]);
    navigate(toolHref(toolById("pdf-ocr"), lang), { viewTransition: true });
  }

  function duplicate() {
    if (!selected) return;
    typing.finish();
    const copy = copyOf(selected, active.id, apart);
    history.commit(addAnnotation(copy));
    view.select(copy.id);
  }

  function paste() {
    const source = clipboard.current;
    if (!source) return false;
    typing.finish();
    const copy = copyOf(source, active.id, source.pageId === active.id ? apart : { x: 0, y: 0 });
    clipboard.current = copy;
    history.commit(addAnnotation(copy));
    view.select(copy.id);
    return true;
  }

  function choose(next: EditorTool) {
    typing.finish();
    view.choose(next);
    if (next === "signature" && !signature.image) setSigning(true);
  }

  function place(point: Point) {
    const { tool, mark } = view;
    if (tool === "text") typing.start(textAt(active.id, point, "", style, size));
    else if (tool === "mark") add(mark === "date" ? textAt(active.id, point, today(locale), style, size) : newMark(mark, active.id, point, size, style));
    else if (tool === "signature" && signature.image) add(newSignature(signature.image, active.id, point, size));
    else if (tool === "signature") setSigning(true);
  }

  function changeItem(change: AnnotationChange, mode: Mode) {
    if (selected) history.apply(changeAnnotation(selected.id, change), mode);
  }

  function restyleItem(change: Partial<Look>, mode: Mode = "commit") {
    if (!selected) {
      typing.restyle(change);
      return;
    }
    history.apply(placeAnnotation(restyled(selected, change)), mode);
    if (selected.kind !== "text" || !selected.edit) setStyle((current) => restyle(current, selected.kind, change));
    if (typing.id === selected.id) typing.restyle(change);
  }

  function restyleTool(change: Partial<Look>) {
    setStyle((current) => restyle(current, view.tool === "mark" && view.mark === "date" ? "text" : view.tool, change));
    typing.restyle(change);
  }

  function insertImage(chosen: File) {
    const page = active;
    encodeImage(chosen).then((image) => add(newImage(image, page.id, pageSize(page, sources))), () => undefined);
  }

  function addBlank() {
    const page = blankPage(size);
    typing.finish();
    history.commit(insertPageAfter(active.id, page));
    view.show(page.id);
  }

  function deletePage() {
    const index = doc.pages.indexOf(active);
    const neighbor = doc.pages[index + 1] ?? doc.pages[index - 1];
    if (!neighbor) return;
    typing.finish();
    history.commit(removePage(active.id));
    view.show(neighbor.id);
  }

  function appendPdf(chosen: File) {
    addSource(chosen).then((added) => {
      const [first] = added;
      if (!first) return;
      history.commit(appendPages(added));
      view.show(first.id);
    }, () => undefined);
  }

  function cropEdge(edge: keyof CropMargins, value: number) {
    history.commit(changePage(active.id, (page) => ({ ...page, crop: clampCrop({ ...page.crop, [edge]: value }, size.width, size.height) })));
  }

  async function exportPdf() {
    typing.finish();
    const snapshot = doc;
    setOutcome({ status: "working" });
    await afterPaint();
    try {
      const meta = snapshot.meta ?? original ?? (await readPdfMeta(data).catch(() => emptyMeta));
      const bytes = await exportEditedPdf({
        baseBytes: data,
        extraSources: extras.map((extra) => extra.data),
        pages: snapshot.pages,
        annotations: snapshot.annotations.filter((annotation) => annotation.kind !== "text" || annotation.edit || annotation.text.trim()),
        meta,
        formValues: formFields.length > 0 ? formValues : undefined,
        flattenForm: formFields.length > 0 ? flattenForm : false,
        redact: (source, boxes) => {
          const pdf = engine.engine.current;
          if (!pdf) throw new Error("PDF engine not ready");
          return pdf.redact(pdfBlob(source), boxes);
        },
      });
      const name = pdfName(file.name, t.suffix);
      const output = new File([pdfBlob(bytes)], name, { type: "application/pdf" });
      saveBlob(output, name);
      setOutcome({ status: "done", doc: snapshot, file: output, size: bytes.length });
    } catch {
      setOutcome({ status: "failed", doc: snapshot });
    }
  }

  function run(shortcut: Shortcut) {
    if (shortcut === "undo" || shortcut === "redo") {
      typing.finish();
      if (shortcut === "undo") history.undo();
      else history.redo();
      return true;
    }
    if (shortcut === "clear") {
      typing.finish();
      view.choose("select");
      return true;
    }
    if (shortcut === "image") {
      imageInput.current?.click();
      return true;
    }
    if (shortcut === "paste") return paste();
    if (typeof shortcut === "object" && "tool" in shortcut) {
      choose(shortcut.tool);
      return true;
    }
    if (!selected) return false;
    if (shortcut === "remove") remove();
    else if (shortcut === "duplicate") duplicate();
    else if (shortcut === "copy") clipboard.current = selected;
    else if (shortcut === "edit") {
      if (selected.kind !== "text") return false;
      typing.edit(selected.id);
    } else history.commit(placeAnnotation(shifted(selected, { x: shortcut.nudge.x / size.width, y: shortcut.nudge.y / size.height })));
    return true;
  }

  useShortcuts(run);

  const kept = new Set(doc.pages.flatMap((page) => (page.source.kind === "base" && (page.source.sourceIndex ?? 0) === 0 ? [page.source.pageIndex] : [])));

  return {
    doc,
    history,
    view,
    typing,
    sources,
    style,
    saved,
    signature,
    signing,
    imageInput,
    item,
    lines: view.tool === "edit" ? uneditedLines(shownLines, fresh ? [...onPage, fresh] : onPage) : [],
    text: {
      reading: text.readingOf(shownLines.length),
      onOcr: toOcr,
      onRetry: text.retry,
      onTurn: () => {
        if (text.found) history.commit(changePage(active.id, rotatePage(uprightTurn(text.found, active.rotation))));
      },
    } satisfies PageText,
    ready: ready && (!redacting || engine.model.state === "ready"),
    engine: redacting ? engine : null,
    loading: redacting || view.tool === "edit" ? engineProgress : null,
    adding,
    failed,
    outcome: currentOutcome(outcome, doc),
    meta: doc.meta ?? original ?? emptyMeta,
    neededMb: Math.round(30 + ((data.byteLength + extraBytes) / 1048576) * 6),
    add,
    remove,
    restore,
    editLine,
    duplicate,
    choose,
    place,
    changeItem,
    restyleItem,
    restyleTool,
    insertImage,
    addBlank,
    deletePage,
    appendPdf,
    cropEdge,
    exportPdf,
    setSigning,
    takeSignature() {
      setSigning(false);
      if (view.tool !== "signature") choose("signature");
    },
    show(id: string) {
      typing.finish();
      view.show(id);
    },
    select(id: string | null) {
      if (typing.id && typing.id !== id) typing.finish();
      view.select(id);
    },
    move: (annotation: Annotation, first: boolean) => history.apply(placeAnnotation(annotation), first ? "commit" : "patch"),
    rotate: (delta: number) => history.commit(changePage(active.id, rotatePage(delta))),
    cropAll: () => history.commit(cropEveryPage(active.crop)),
    resetCrop: () => history.commit(changePage(active.id, (page) => ({ ...page, crop: zeroCrop }))),
    changeMeta: (meta: PdfMeta, mode: Mode) => history.apply(setMeta(meta), mode),
    clearMeta: () => history.commit(setMeta(emptyMeta)),
    formFields: formFields.filter((field) => !field.place || kept.has(field.place.page)),
    formValues,
    flattenForm,
    changeFormField: (name: string, value: string | boolean) => {
      setFormValues((prev) => ({ ...prev, [name]: value }));
      setOutcome({ status: "idle" });
    },
    changeFlattenForm: (next: boolean) => {
      setFlattenForm(next);
      setOutcome({ status: "idle" });
    },
  };
}

function DraftOffer({ draft, onRestore, onDiscard }: { draft: SavedDraft; onRestore: () => void; onDiscard: () => void }) {
  const t = useMessages().tools["pdf-editor"].ui;
  return (
    <div className="mx-auto flex w-full max-w-lg flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-card px-4 py-3 text-sm">
      <HistoryIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <p className="min-w-0 flex-1 text-pretty">{t.draftFound(draft.fileName, draft.pages.length, draft.annotations.length)}</p>
      <div className="flex items-center gap-1.5">
        <Button size="sm" onClick={onRestore}>
          {t.draftRestore}
        </Button>
        <Button variant="ghost" size="sm" onClick={onDiscard}>
          {t.draftDiscard}
        </Button>
      </div>
    </div>
  );
}

function EditorCanvas({ lang, file, editor, onFiles }: { lang: Lang; file: File; editor: EditorModel; onFiles: (files: File[]) => void }) {
  const t = useMessages().tools["pdf-editor"].ui;
  const { doc, history, view, typing, signature, loading } = editor;
  const exporting = useSlow(editor.outcome.status === "working");
  const waiting = useSlow(loading !== null);
  let notice = null;
  if (exporting) notice = <Working title={t.exporting} />;
  else if (waiting && loading) notice = <Working title={loading.title} detail={loading.detail} value={loading.value} />;
  return (
    <Canvas aria-label={file.name} className="@container/canvas gap-3">
      <div className="@2xl/main:hidden">
        <FileBar lang={lang} file={file} count={doc.pages.length} onFiles={onFiles} />
      </div>
      <EditorBar
        tool={view.tool}
        shape={view.shape}
        mark={view.mark}
        signature={signature.image}
        text={editor.text}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        zoom={view.zoom}
        imageInput={editor.imageInput}
        onTool={editor.choose}
        onShape={view.setShape}
        onMark={view.setMark}
        onSignature={() => editor.setSigning(true)}
        onImage={editor.insertImage}
        onUndo={() => {
          typing.finish();
          history.undo();
        }}
        onRedo={() => {
          typing.finish();
          history.redo();
        }}
        onZoom={view.setZoom}
      />
      <div className="relative flex min-h-0 flex-col-reverse gap-3 @max-2xl/main:max-h-[calc(100dvh-7rem)] @xl/canvas:flex-row @2xl/main:h-(--stage-h) @2xl/main:[contain:size]">
        {notice && (
          <div className="absolute inset-0 z-10 grid animate-in place-items-center rounded-lg bg-muted/80 duration-200 fade-in motion-reduce:animate-none">
            {notice}
          </div>
        )}
        {doc.pages.length > 1 && (
          <PageRail
            pages={doc.pages}
            sources={editor.sources}
            activeId={view.active.id}
            marked={new Set(doc.annotations.map((annotation) => annotation.pageId))}
            onSelect={editor.show}
          />
        )}
        <PageStage
          key={view.active.id}
          page={view.active}
          sources={editor.sources}
          annotations={doc.annotations.filter((annotation) => annotation.pageId === view.active.id)}
          tool={view.tool}
          shape={view.shape}
          style={editor.style}
          selectedId={view.selected?.id ?? null}
          zoom={view.zoom}
          typing={typing.shown?.pageId === view.active.id ? typing.shown : null}
          lines={editor.lines}
          onSelect={editor.select}
          onAdd={editor.add}
          onMove={editor.move}
          onPlace={editor.place}
          onEdit={typing.edit}
          onLine={editor.editLine}
          onType={typing.type}
          onTyped={typing.finish}
        />
      </div>
      <SignatureDialog
        open={editor.signing}
        sign={signature.sign}
        ready={signature.image !== null}
        onOpenChange={editor.setSigning}
        onUse={editor.takeSignature}
      />
    </Canvas>
  );
}

function EditorPanel({ lang, file, editor, onFiles }: { lang: Lang; file: File; editor: EditorModel; onFiles: (files: File[]) => void }) {
  const texts = useMessages().tools["pdf-editor"];
  const { doc, view } = editor;
  return (
    <Panel aria-label={texts.name}>
      <div className="hidden @2xl/main:block">
        <FileBar lang={lang} file={file} count={doc.pages.length} onFiles={onFiles} />
      </div>
      <MemoryWarning neededMb={editor.neededMb} />
      {editor.item ? (
        <ItemOptions
          key={editor.item.id}
          item={editor.item}
          onChange={editor.changeItem}
          onLook={editor.restyleItem}
          onDuplicate={editor.duplicate}
          onDelete={editor.remove}
          onRestore={editor.restore}
        />
      ) : (
        <ToolOptions tool={view.tool} shape={view.shape} mark={view.mark} look={toolLook(editor.style, view.tool)} onChange={editor.restyleTool} />
      )}
      <PageOptions
        number={doc.pages.indexOf(view.active) + 1}
        total={doc.pages.length}
        size={pageSize(view.active, editor.sources)}
        adding={editor.adding}
        failed={editor.failed}
        onRotate={editor.rotate}
        onDelete={editor.deletePage}
        onBlank={editor.addBlank}
        onPdf={editor.appendPdf}
      />
      <FormOptions
        fields={editor.formFields}
        values={editor.formValues}
        flatten={editor.flattenForm}
        onChange={editor.changeFormField}
        onFlatten={editor.changeFlattenForm}
      />
      <CropOptions crop={view.active.crop} onEdge={editor.cropEdge} onAll={editor.cropAll} onReset={editor.resetCrop} />
      <MetaOptions meta={editor.meta} onChange={editor.changeMeta} onClear={editor.clearMeta} />
      <ExportResult
        lang={lang}
        outcome={editor.outcome}
        pages={doc.pages.length}
        notes={doc.annotations.length}
        redacted={doc.annotations.some((annotation) => annotation.kind === "redact")}
        engine={editor.engine}
        loading={editor.engine ? editor.loading : null}
        saved={editor.saved}
        ready={editor.ready}
        onExport={editor.exportPdf}
      />
    </Panel>
  );
}

function Editor(props: EditorProps) {
  const editor = useEditor(props);
  return (
    <Workspace>
      <EditorCanvas lang={props.lang} file={props.file} editor={editor} onFiles={props.onFiles} />
      <EditorPanel lang={props.lang} file={props.file} editor={editor} onFiles={props.onFiles} />
    </Workspace>
  );
}

function Loader({ lang, file, draft, onFiles }: { lang: Lang; file: File; draft?: SavedDraft; onFiles: (files: File[]) => void }) {
  const state = usePdfPages(file, editProblem);
  if (state.status === "ready") return <Editor lang={lang} file={file} data={state.data} pages={state.pages} draft={draft} onFiles={onFiles} />;
  return <PdfLoading lang={lang} file={file} problem={state.status === "problem" ? state.problem : undefined} onFiles={onFiles} />;
}

export default function PdfEditor({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<Source | null>(null);
  const [saved, setSaved] = useState<SavedDraft | null>(null);

  useEffect(() => {
    let active = true;
    loadDraft().then((found) => {
      if (active && found) setSaved(found);
    }, () => undefined);
    return () => {
      active = false;
    };
  }, []);

  function open(files: File[]) {
    const [file] = files;
    if (!file) return;
    void clearDraft();
    setSaved(null);
    setSource({ id: crypto.randomUUID(), file });
  }

  function restore(draft: SavedDraft) {
    setSource({ id: crypto.randomUUID(), file: new File([draft.baseBytes.slice()], draft.fileName, { type: "application/pdf" }), draft });
    setSaved(null);
  }

  function discard() {
    void clearDraft();
    setSaved(null);
  }

  if (source) return <Loader key={source.id} lang={lang} file={source.file} draft={source.draft} onFiles={open} />;
  return (
    <WorkspaceEmpty className="gap-4">
      {saved && <DraftOffer draft={saved} onRestore={() => restore(saved)} onDiscard={discard} />}
      <FileDrop lang={lang} kind="pdf" onFiles={open} />
    </WorkspaceEmpty>
  );
}
