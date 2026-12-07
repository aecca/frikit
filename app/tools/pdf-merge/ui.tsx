import { cn } from "cn";
import { type MouseEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, FileTextIcon, FileWarningIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MoveButtons } from "~/components/sortable";
import { Button } from "~/components/ui/button";
import { Canvas, CanvasBar, Panel, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { usePreviews } from "~/lib/codecs/thumbnail";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { encodeCanvas } from "~/lib/image";
import { mapLimit } from "~/lib/limit";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { openPdf, renderPage } from "~/lib/pdf";
import { loadPdf, pdfBlob, problemOf } from "~/lib/pdf-edit";
import type { PdfProblem } from "~/lib/pdf-problems";
import { orderBy, sortHandle, useSortable } from "~/lib/sortable";
import { mergePdfs } from "./logic";

type Texts = Messages["tools"]["pdf-merge"]["ui"];
type Item = { id: string; file: File; pages?: number; cover?: string; problem?: PdfProblem };
type Ready = Item & { pages: number };
type Done = { pages: number; size: number; file: File };

type CardProps = {
  t: Texts;
  item: Item;
  index: number;
  count: number;
  dragged: boolean;
  onGrab: (event: PointerEvent<HTMLElement>, id: string) => void;
  onMenu: (event: MouseEvent) => void;
  onMove: (id: string, by: number) => void;
  onRemove: (item: Item, index: number) => void;
};

const coverSide = 480;

async function coverOf(bytes: Uint8Array) {
  const document = await openPdf(bytes);
  try {
    const { width, height } = (await document.getPage(1)).getViewport({ scale: 1 });
    const canvas = await renderPage(document, 1, { scale: coverSide / Math.max(width, height) });
    try {
      return await encodeCanvas(canvas, "jpeg", 0.85);
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    void document.loadingTask.destroy();
  }
}

async function readPdf(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pages = (await loadPdf(bytes)).getPageCount();
  return { pages, cover: await coverOf(bytes).catch(() => undefined) };
}

function useFiles(onChange: () => void) {
  const [items, setItems] = useState<Item[]>([]);
  const covers = usePreviews();
  const alive = useRef(true);
  const removed = useRef(new Set<string>());

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  function change(next: (current: Item[]) => Item[]) {
    setItems(next);
    onChange();
  }

  function update(id: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  async function add(files: File[]) {
    const added = files.map((file) => ({ id: crypto.randomUUID(), file }));
    change((current) => [...current, ...added]);
    await mapLimit(added, 1, async (item) => {
      if (!alive.current || removed.current.has(item.id)) return;
      try {
        const read = await readPdf(item.file);
        if (!alive.current || removed.current.has(item.id)) return;
        update(item.id, { pages: read.pages, cover: read.cover && covers.track(read.cover) });
      } catch (error) {
        update(item.id, { problem: problemOf(error) });
      }
    });
  }

  function remove(item: Item) {
    removed.current.add(item.id);
    covers.release(item.cover);
    change((current) => current.filter((other) => other.id !== item.id));
  }

  return { items, change, add, remove };
}

export default function PdfMerge({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["pdf-merge"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const [done, setDone] = useState<Done | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState("");
  const { items, change, add, remove } = useFiles(() => {
    setDone(null);
    setFailed(false);
  });
  const names = new Map(items.map((item) => [item.id, item.file.name]));
  const sortable = useSortable(
    items.map((item) => item.id),
    (ids) => change((current) => orderBy(current, ids)),
    (id, position, total) => setNotice(t.moved(names.get(id) ?? "", position, total)),
  );

  const ready = items.filter((item): item is Ready => item.pages !== undefined);
  const pending = items.some((item) => item.pages === undefined && !item.problem);
  const skipped = items.filter((item) => item.problem).length;
  const pages = ready.reduce((sum, item) => sum + item.pages, 0);
  const bytes = ready.reduce((sum, item) => sum + item.file.size, 0);

  function discard(item: Item, index: number) {
    flushSync(() => remove(item));
    sortable.focus(index, "[data-remove]");
  }

  async function merge() {
    setFailed(false);
    try {
      const sources = await Promise.all(ready.map(async (item) => new Uint8Array(await item.file.arrayBuffer())));
      const merged = await mergePdfs(sources);
      const file = new File([pdfBlob(merged)], t.filename, { type: "application/pdf" });
      saveBlob(file, file.name);
      setDone({ pages, size: merged.length, file });
    } catch {
      setFailed(true);
    }
  }

  function note() {
    if (failed) return t.failed;
    if (done) return t.done(done.pages, formatBytes(done.size, locale));
    if (pending) return t.reading;
    if (ready.length < 2) return t.needTwo;
    const summary = `${t.summary(ready.length, pages)} · ${formatBytes(bytes, locale)}`;
    return skipped > 0 ? `${summary}. ${t.skipped(skipped)}` : summary;
  }

  if (items.length === 0) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="pdf" multiple onFiles={add} />
      </WorkspaceEmpty>
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={t.filename}>
        <CanvasBar title={t.filename}>
          <FileDrop lang={lang} kind="pdf" multiple compact onFiles={add} />
        </CanvasBar>
        <ul
          ref={sortable.listRef}
          aria-label={t.list}
          className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-4 gap-y-5 select-none @5xl/main:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]"
        >
          {items.map((item, index) => (
            <FileCard
              key={item.id}
              t={t}
              item={item}
              index={index}
              count={items.length}
              dragged={sortable.dragging === item.id}
              onGrab={sortable.grab}
              onMenu={sortable.menu}
              onMove={sortable.move}
              onRemove={discard}
            />
          ))}
        </ul>
        <p aria-live="polite" className="sr-only">
          {notice}
        </p>
      </Canvas>
      <Panel aria-label={texts.name}>
        <PanelResult className="border-t-0 pt-0">
          <p aria-live="polite" className={cn("min-h-5 text-sm text-pretty tabular-nums", failed ? "text-destructive" : "text-muted-foreground")}>
            {note()}
          </p>
          <MainButton size="lg" className="w-full" disabled={pending || ready.length < 2} onClick={merge}>
            <DownloadIcon />
            {t.merge}
          </MainButton>
          {done && <ContinueWith className="w-full justify-center" files={() => [done.file]} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function FileCard({ t, item, index, count, dragged, onGrab, onMenu, onMove, onRemove }: CardProps) {
  const name = item.file.name;
  return (
    <li data-sort-id={item.id} className="grid content-start gap-2">
      <div
        onPointerDown={(event) => onGrab(event, item.id)}
        onContextMenu={onMenu}
        className={cn("relative aspect-[3/4]", sortHandle, dragged && "opacity-40")}
      >
        <Cover item={item} />
      </div>
      <div className="grid gap-0.5">
        <p className="truncate text-[13px] font-medium" title={name}>
          {name}
        </p>
        <div className="flex min-h-7 items-center justify-between gap-1">
          <span className="truncate text-[13px] text-muted-foreground tabular-nums">
            {item.pages !== undefined ? t.pages(item.pages) : item.problem ? null : t.reading}
          </span>
          <div className="flex shrink-0 items-center gap-0.5">
            <MoveButtons name={name} index={index} count={count} labels={t} onMove={(by) => onMove(item.id, by)} />
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground"
              data-remove=""
              aria-label={`${t.remove}: ${name}`}
              onClick={() => onRemove(item, index)}
            >
              <XIcon />
            </Button>
          </div>
        </div>
      </div>
    </li>
  );
}

function Cover({ item }: { item: Item }) {
  const problems = useMessages().pdfProblems;
  if (item.problem) {
    return (
      <div className="grid size-full place-content-center justify-items-center gap-2 rounded-sm bg-muted p-3 text-center">
        <FileWarningIcon aria-hidden className="size-6 stroke-[1.5] text-muted-foreground" />
        <p className="text-xs text-pretty text-destructive">{problems[item.problem]}</p>
      </div>
    );
  }
  if (item.cover) {
    return (
      <img
        src={item.cover}
        alt=""
        draggable={false}
        className="absolute inset-0 m-auto max-h-full max-w-full rounded-sm bg-white shadow-xs ring-1 ring-foreground/10 [-webkit-user-drag:none]"
      />
    );
  }
  if (item.pages !== undefined) {
    return (
      <div className="grid size-full place-items-center rounded-sm bg-muted">
        <FileTextIcon aria-hidden className="size-6 stroke-[1.5] text-muted-foreground" />
      </div>
    );
  }
  return <div className="size-full animate-pulse rounded-sm bg-muted" />;
}
