import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { FileDrop } from "~/components/file-drop";
import { HistoryIcon } from "~/components/icons";
import { MemoryWarning } from "~/components/memory-warning";
import { type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { PdfLoading } from "~/components/pdf-workspace";
import { Button } from "~/components/ui/button";
import { Canvas, Panel, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import type { Point } from "~/lib/geometry";
import { usePdfEngine } from "~/lib/mupdf/engine";
import type { Lang } from "~/lib/paths";
import { editProblem, pdfBlob, pdfName } from "~/lib/pdf-edit";
import { loadPdfPages } from "~/lib/pdf-pages";
import { EditorBar, FileBar, PageRail, PageStage } from "./canvas";
import {
  addAnnotation,
  type AnnotationChange,
  appendPages,
  blankPage,
  changeAnnotation,
  changePage,
  cropEveryPage,
  currentOutcome,
  type Doc,
  defaultStyle,
  initialDoc,
  insertPageAfter,
  type Look,
  type Mode,
  newImage,
  type Outcome,
  placeAnnotation,
  removeAnnotation,
  removePage,
  restyle,
  rotatePage,
  setMeta,
  shifted,
  sourcePages,
  toolLook,
  useDocHistory,
  zoomSteps,
} from "./document";
import { clearDraft, loadDraft, saveDraft, type SavedDraft } from "./draft";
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
  zeroCrop,
} from "./logic";
import { CropOptions, ExportResult, FormOptions, ItemOptions, MetaOptions, PageOptions, ToolOptions } from "./panel";
import { encodeImage, pageSize, type SourcePages } from "./raster";

type Source = { id: string; file: File; draft?: SavedDraft };
type Extra = { data: Uint8Array; pages?: PdfPages | null };
type Shortcut = "undo" | "redo" | "remove" | "clear" | Point;
type EditorProps = { lang: Lang; file: File; data: Uint8Array; pages: PdfPages; draft?: SavedDraft; onFiles: (files: File[]) => void };
type Autosave = { name: string; data: Uint8Array; extras: Extra[]; doc: Doc; original: PdfMeta | null; touched: boolean };
type EditorModel = ReturnType<typeof useEditor>;

const nudges = new Map<string, Point>([
  ["ArrowLeft", { x: -1, y: 0 }],
  ["ArrowRight", { x: 1, y: 0 }],
  ["ArrowUp", { x: 0, y: -1 }],
  ["ArrowDown", { x: 0, y: 1 }],
]);

function shortcutOf(event: KeyboardEvent): Shortcut | null {
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest("input, textarea, select, [contenteditable='true'], [role='slider']")) return null;
  const key = event.key.toLowerCase();
  if (event.metaKey || event.ctrlKey) {
    if (key === "z") return event.shiftKey ? "redo" : "undo";
    return key === "y" ? "redo" : null;
  }
  if (key === "delete" || key === "backspace") return "remove";
  if (key === "escape") return "clear";
  const nudge = nudges.get(event.key);
  const onItem = !target || target === document.body || target.closest("[data-annotation]");
  if (!nudge || !onItem) return null;
  const step = event.shiftKey ? 0.02 : 0.004;
  return { x: nudge.x * step, y: nudge.y * step };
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

function useView(doc: Doc) {
  const [activeId, setActiveId] = useState("");
  const [tool, setTool] = useState<EditorTool>("select");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [zoom, setZoom] = useState(() => zoomSteps.indexOf(1));
  const active = doc.pages.find((page) => page.id === activeId) ?? doc.pages[0];
  const selected = doc.annotations.find((annotation) => annotation.id === selectedId && annotation.pageId === active.id);

  return {
    active,
    selected,
    tool,
    zoom,
    fresh: fresh !== null && selected?.id === fresh,
    setZoom,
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
      setFresh(null);
    },
    created(annotation: Annotation) {
      setSelectedId(annotation.id);
      if (annotation.kind === "text" || annotation.kind === "image") setTool("select");
      setFresh(annotation.kind === "text" ? annotation.id : null);
    },
  };
}

function useEditor({ file, data, pages, draft }: EditorProps) {
  const t = useMessages().tools["pdf-editor"].ui;
  const history = useDocHistory(() => initialDoc(pages.sizes, draft), Boolean(draft));
  const { doc } = history;
  const view = useView(doc);
  const { extras, ready, adding, failed, add: addSource } = useExtraSources(draft);
  const original = useOriginalMeta(data, Boolean(draft));
  const formFields = useFormFields(data, pages.document);
  const [formValues, setFormValues] = useState<FormFieldValues>({});
  const [flattenForm, setFlattenForm] = useState(false);
  const redacting = needsRedaction(doc.pages, doc.annotations);
  const engine = usePdfEngine(redacting);
  const saved = useAutosave({ name: file.name, data, extras, doc, original, touched: history.touched }, Boolean(draft));
  const [style, setStyle] = useState(defaultStyle);
  const [outcome, setOutcome] = useState<Outcome>({ status: "idle" });
  const sources: SourcePages = [pages, ...extras.map((extra) => extra.pages ?? undefined)];
  const extraBytes = extras.reduce((total, extra) => total + extra.data.byteLength, 0);
  const { active, selected } = view;

  function add(annotation: Annotation) {
    history.commit(addAnnotation(annotation));
    view.created(annotation);
  }

  function remove() {
    if (!selected) return;
    history.commit(removeAnnotation(selected.id));
    view.select(null);
  }

  function changeItem(change: AnnotationChange, mode: Mode) {
    if (selected) history.apply(changeAnnotation(selected.id, change), mode);
  }

  function restyleItem(change: Partial<Look>) {
    if (!selected) return;
    history.commit(changeAnnotation(selected.id, change));
    setStyle((current) => restyle(current, selected.kind, change));
  }

  function insertImage(chosen: File) {
    const page = active;
    encodeImage(chosen).then((image) => add(newImage(image, page.id, pageSize(page, sources))), () => undefined);
  }

  function addBlank() {
    const page = blankPage(pageSize(active, sources));
    history.commit(insertPageAfter(active.id, page));
    view.show(page.id);
  }

  function deletePage() {
    const index = doc.pages.indexOf(active);
    const neighbor = doc.pages[index + 1] ?? doc.pages[index - 1];
    if (!neighbor) return;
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
    const size = pageSize(active, sources);
    history.commit(changePage(active.id, (page) => ({ ...page, crop: clampCrop({ ...page.crop, [edge]: value }, size.width, size.height) })));
  }

  async function exportPdf() {
    const snapshot = doc;
    setOutcome({ status: "working" });
    try {
      const meta = snapshot.meta ?? original ?? (await readPdfMeta(data).catch(() => emptyMeta));
      const bytes = await exportEditedPdf({
        baseBytes: data,
        extraSources: extras.map((extra) => extra.data),
        pages: snapshot.pages,
        annotations: snapshot.annotations,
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

  useShortcuts((shortcut) => {
    if (shortcut === "undo") history.undo();
    else if (shortcut === "redo") history.redo();
    else if (shortcut === "clear") view.choose("select");
    else if (!selected) return false;
    else if (shortcut === "remove") remove();
    else history.commit(placeAnnotation(shifted(selected, shortcut)));
    return true;
  });

  const kept = new Set(doc.pages.flatMap((page) => (page.source.kind === "base" && (page.source.sourceIndex ?? 0) === 0 ? [page.source.pageIndex] : [])));

  return {
    doc,
    history,
    view,
    sources,
    style,
    saved,
    ready: ready && (!redacting || engine.model.state === "ready"),
    engine: redacting ? engine : null,
    adding,
    failed,
    outcome: currentOutcome(outcome, doc),
    meta: doc.meta ?? original ?? emptyMeta,
    neededMb: Math.round(30 + ((data.byteLength + extraBytes) / 1048576) * 6),
    add,
    remove,
    changeItem,
    restyleItem,
    insertImage,
    addBlank,
    deletePage,
    appendPdf,
    cropEdge,
    exportPdf,
    move: (annotation: Annotation, first: boolean) => history.apply(placeAnnotation(annotation), first ? "commit" : "patch"),
    restyleTool: (change: Partial<Look>) => setStyle((current) => restyle(current, view.tool, change)),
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
  const { doc, history, view } = editor;
  return (
    <Canvas aria-label={file.name} className="@container/canvas gap-3">
      <div className="@2xl/main:hidden">
        <FileBar lang={lang} file={file} count={doc.pages.length} onFiles={onFiles} />
      </div>
      <EditorBar
        tool={view.tool}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        zoom={view.zoom}
        onTool={view.choose}
        onImage={editor.insertImage}
        onUndo={history.undo}
        onRedo={history.redo}
        onZoom={view.setZoom}
      />
      <div className="flex min-h-0 flex-col-reverse gap-3 @max-2xl/main:max-h-[calc(100dvh-7rem)] @xl/canvas:flex-row @2xl/main:h-(--stage-h) @2xl/main:[contain:size]">
        {doc.pages.length > 1 && (
          <PageRail
            pages={doc.pages}
            sources={editor.sources}
            activeId={view.active.id}
            marked={new Set(doc.annotations.map((annotation) => annotation.pageId))}
            onSelect={view.show}
          />
        )}
        <PageStage
          key={view.active.id}
          page={view.active}
          sources={editor.sources}
          annotations={doc.annotations.filter((annotation) => annotation.pageId === view.active.id)}
          tool={view.tool}
          style={editor.style}
          selectedId={view.selected?.id ?? null}
          zoom={view.zoom}
          onSelect={view.select}
          onAdd={editor.add}
          onMove={editor.move}
        />
      </div>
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
      {view.selected ? (
        <ItemOptions
          key={view.selected.id}
          item={view.selected}
          fresh={view.fresh}
          onChange={editor.changeItem}
          onLook={editor.restyleItem}
          onDelete={editor.remove}
        />
      ) : (
        <ToolOptions tool={view.tool} look={toolLook(editor.style, view.tool)} onChange={editor.restyleTool} />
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
