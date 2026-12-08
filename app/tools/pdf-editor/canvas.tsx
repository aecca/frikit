import { cn } from "cn";
import { type MouseEvent, type PointerEvent, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { FileDrop } from "~/components/file-drop";
import { PageThumbnail, usePagePreview } from "~/components/pdf-pages";
import { CanvasBar } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { formatBytes } from "~/lib/files";
import type { Point, Size } from "~/lib/geometry";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { normalizeRotation } from "~/lib/pdf-edit";
import { finishShape, growShape, type Handle, newShape, resized, type Shape, type ShapeTool, shifted, sizedText, type Style, zoomSteps } from "./document";
import type { ViewLine } from "./edits";
import { EditCovers, erased, type Grab, Item, LineLayer, nearest, type Press, type Pull, ShapeLayer, type Tap } from "./layers";
import { type Annotation, clampCrop, type CropMargins, type EditorTool, type PageItem, type ShapeKind, type TextAnnotation } from "./logic";
import { pageSize, type SourcePages, sourceOf } from "./raster";
import { TextEditor } from "./text-box";

type Move = { origin: Annotation; start: Point; client: Point; moved: boolean; handle?: Handle; span?: Size; sheet?: Size };
type Held = { id: string; known: boolean; moved: boolean };
type Spot = { point: Point; client: Point };

const arrows = new Map<string, Point>([
  ["ArrowLeft", { x: -1, y: 0 }],
  ["ArrowRight", { x: 1, y: 0 }],
  ["ArrowUp", { x: 0, y: -1 }],
  ["ArrowDown", { x: 0, y: 1 }],
]);

const slop = 4;

const pointers: Record<EditorTool, string> = {
  select: "cursor-default touch-manipulation",
  edit: "cursor-default touch-manipulation",
  text: "cursor-text touch-manipulation",
  signature: "cursor-copy touch-manipulation",
  mark: "cursor-copy touch-manipulation",
  highlight: "cursor-crosshair touch-none",
  shape: "cursor-crosshair touch-none",
  whiteout: "cursor-crosshair touch-none",
  redact: "cursor-crosshair touch-none",
  draw: "cursor-crosshair touch-none",
};

function pointIn(element: HTMLElement | null, event: { clientX: number; clientY: number }): Point {
  const rect = element?.getBoundingClientRect();
  if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
  return {
    x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
    y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
  };
}

function shapeToolOf(tool: EditorTool, shape: ShapeKind): ShapeTool | null {
  if (tool === "shape") return shape;
  return tool === "highlight" || tool === "whiteout" || tool === "redact" || tool === "draw" ? tool : null;
}

function renderWidth(width: number) {
  return width > 0 ? Math.min(1200, Math.ceil(width / 160) * 160) : undefined;
}

function scrollWithin(list: HTMLElement, item: HTMLElement) {
  const outer = list.getBoundingClientRect();
  const inner = item.getBoundingClientRect();
  list.scrollBy({
    left: Math.min(0, inner.left - outer.left) + Math.max(0, inner.right - outer.right),
    top: Math.min(0, inner.top - outer.top) + Math.max(0, inner.bottom - outer.bottom),
  });
}

function useWidth(ref: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

export function FileBar({ lang, file, count, onFiles }: { lang: Lang; file: File; count: number; onFiles: (files: File[]) => void }) {
  const t = useMessages().tools["pdf-editor"].ui;
  const locale = useNumberLocale(lang);
  return (
    <CanvasBar title={file.name} meta={`${t.pages(count)} · ${formatBytes(file.size, locale)}`}>
      <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
    </CanvasBar>
  );
}

function RailThumb({ page, sources }: { page: PageItem; sources: SourcePages }) {
  const { pages, index } = sourceOf(page, sources);
  if (pages) return <PageThumbnail pages={pages} index={index} rotation={page.rotation} />;
  const size = pageSize(page, sources);
  return <span className="block rounded-sm border bg-white" style={{ aspectRatio: `${size.width} / ${size.height}` }} />;
}

export function PageRail({
  pages,
  sources,
  activeId,
  marked,
  onSelect,
}: {
  pages: PageItem[];
  sources: SourcePages;
  activeId: string;
  marked: Set<string>;
  onSelect: (id: string) => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  const reveal = useCallback((node: HTMLButtonElement | null) => {
    const list = node?.closest("ol");
    if (node && list) scrollWithin(list, node);
  }, []);

  return (
    <ol
      aria-label={t.pages(pages.length)}
      className="flex shrink-0 gap-2 overflow-x-auto p-1 [scrollbar-width:thin] @xl/canvas:w-20 @xl/canvas:flex-col @xl/canvas:overflow-x-hidden @xl/canvas:overflow-y-auto"
    >
      {pages.map((page, index) => (
        <li key={page.id} className="shrink-0">
          <button
            ref={page.id === activeId ? reveal : undefined}
            type="button"
            aria-current={page.id === activeId ? "page" : undefined}
            aria-label={t.pageOf(index + 1, pages.length)}
            onClick={() => onSelect(page.id)}
            className="group grid w-12 gap-1 rounded-md outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring @xl/canvas:w-full"
          >
            <span className="block rounded-sm transition-shadow group-hover:ring-1 group-hover:ring-foreground/25 group-aria-[current=page]:ring-2 group-aria-[current=page]:ring-foreground">
              <RailThumb page={page} sources={sources} />
            </span>
            <span className="flex items-center justify-center gap-1 text-xs text-muted-foreground tabular-nums group-aria-[current=page]:font-medium group-aria-[current=page]:text-foreground">
              {index + 1}
              {marked.has(page.id) && <span aria-hidden className="size-1.5 rounded-full bg-brand" />}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function PagePreview({ url, rotation, size }: { url: string | null; rotation: number; size: Size }) {
  if (!url) return null;
  const turned = normalizeRotation(rotation) % 180 !== 0;
  return (
    <img
      src={url}
      alt=""
      draggable={false}
      className="pointer-events-none absolute top-1/2 left-1/2 max-w-none"
      style={{
        width: turned ? `${(size.height / size.width) * 100}%` : "100%",
        height: turned ? `${(size.width / size.height) * 100}%` : "100%",
        transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
      }}
    />
  );
}

function PagePicture({ page, sources, size, room, zoom }: { page: PageItem; sources: SourcePages; size: Size; room: number; zoom: number }) {
  const { pages, index } = sourceOf(page, sources);
  const turned = normalizeRotation(page.rotation) % 180 !== 0;
  const across = Math.min(room, (size.width * 4) / 3) * (turned ? size.height / size.width : 1);
  const base = renderWidth(across);
  const sharp = renderWidth(across * zoom);
  const low = usePagePreview(pages, index, base);
  const high = usePagePreview(pages, index, base && sharp && sharp > base ? sharp : undefined);
  return (
    <>
      <PagePreview url={low} rotation={page.rotation} size={size} />
      <PagePreview url={high} rotation={page.rotation} size={size} />
    </>
  );
}

function CropShade({ crop, size }: { crop: CropMargins; size: Size }) {
  const edges = clampCrop(crop, size.width, size.height);
  if (edges.top + edges.right + edges.bottom + edges.left === 0) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 *:absolute *:bg-black/25">
      <div className="inset-x-0 top-0" style={{ height: `${(edges.top / size.height) * 100}%` }} />
      <div className="inset-x-0 bottom-0" style={{ height: `${(edges.bottom / size.height) * 100}%` }} />
      <div className="inset-y-0 left-0" style={{ width: `${(edges.left / size.width) * 100}%` }} />
      <div className="inset-y-0 right-0" style={{ width: `${(edges.right / size.width) * 100}%` }} />
    </div>
  );
}

export function PageStage({
  page,
  sources,
  annotations,
  tool,
  shape,
  style,
  selectedId,
  zoom,
  typing,
  lines,
  onSelect,
  onAdd,
  onMove,
  onPlace,
  onEdit,
  onLine,
  onType,
  onTyped,
}: {
  page: PageItem;
  sources: SourcePages;
  annotations: Annotation[];
  tool: EditorTool;
  shape: ShapeKind;
  style: Style;
  selectedId: string | null;
  zoom: number;
  typing: TextAnnotation | null;
  lines: ViewLine[];
  onSelect: (id: string | null) => void;
  onAdd: (annotation: Annotation) => void;
  onMove: (annotation: Annotation, first: boolean) => void;
  onPlace: (point: Point) => void;
  onEdit: (id: string) => void;
  onLine: (line: ViewLine) => void;
  onType: (text: string) => void;
  onTyped: () => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  const box = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const tap = useRef<Spot | null>(null);
  const drawing = useRef<Shape | null>(null);
  const moving = useRef<Move | null>(null);
  const pressed = useRef<Held | null>(null);
  const [draft, setDraft] = useState<Shape | null>(null);
  const room = useWidth(box);
  const across = useWidth(sheet);
  const size = pageSize(page, sources);
  const placing = tool === "text" || tool === "signature" || tool === "mark";
  const shapeTool = shapeToolOf(tool, shape);
  const writing = tool === "text" || tool === "edit";
  const edited = [...annotations, ...(typing && !annotations.some((annotation) => annotation.id === typing.id) ? [typing] : [])].flatMap((annotation) =>
    annotation.kind === "text" && annotation.edit ? [annotation] : [],
  );

  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    if (typing) onTyped();
    const point = pointIn(sheet.current, event);
    if (placing) {
      tap.current = { point, client: { x: event.clientX, y: event.clientY } };
    } else if (shapeTool) {
      event.currentTarget.setPointerCapture(event.pointerId);
      drawing.current = newShape(shapeTool, page.id, point, style);
      setDraft(drawing.current);
    } else {
      onSelect(null);
    }
  }

  function reshaped(move: Move, delta: Point) {
    const { origin, handle, span, sheet: whole } = move;
    if (!handle) return shifted(origin, delta);
    if (origin.kind !== "text") return resized(origin, handle, delta, size);
    if (!span || !whole) return origin;
    const right = delta.x * whole.width;
    const down = delta.y * whole.height;
    const factor = 1 + (right * span.width + down * span.height) / (span.width ** 2 + span.height ** 2 || 1);
    return sizedText(origin, origin.size * factor);
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const move = moving.current;
    if (move) {
      if (!move.moved && Math.hypot(event.clientX - move.client.x, event.clientY - move.client.y) < slop) return;
      const point = pointIn(sheet.current, event);
      onMove(reshaped(move, { x: point.x - move.start.x, y: point.y - move.start.y }), !move.moved);
      move.moved = true;
      if (pressed.current) pressed.current.moved = true;
    } else if (drawing.current) {
      drawing.current = growShape(drawing.current, pointIn(sheet.current, event));
      setDraft(drawing.current);
    }
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    const done = drawing.current && finishShape(drawing.current);
    moving.current = null;
    drawing.current = null;
    setDraft(null);
    if (event.type === "pointerup" && done) onAdd(done);
  }

  function click(event: MouseEvent<HTMLDivElement>) {
    const spot = tap.current;
    tap.current = null;
    if (!spot || !placing || Math.hypot(event.clientX - spot.client.x, event.clientY - spot.client.y) > slop * 2) return;
    flushSync(() => onPlace(spot.point));
  }

  const grab: Grab = (event, annotation) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    if (typing && typing.id !== annotation.id) onTyped();
    if (writing && annotation.kind === "text") return;
    pressed.current = { id: annotation.id, known: annotation.id === selectedId, moved: false };
    onSelect(annotation.id);
    if (erased(annotation)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    moving.current = { origin: annotation, start: pointIn(sheet.current, event), client: { x: event.clientX, y: event.clientY }, moved: false };
  };

  const tapItem: Tap = (event, annotation) => {
    const press = pressed.current;
    pressed.current = null;
    if (annotation.kind !== "text") return;
    const again = press?.id === annotation.id && press.known && !press.moved;
    if (writing || again || event.detail >= 2) flushSync(() => onEdit(annotation.id));
  };

  const pull: Pull = (event, annotation, handle) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const span = event.currentTarget.parentElement?.getBoundingClientRect();
    const whole = sheet.current?.getBoundingClientRect();
    moving.current = {
      origin: annotation,
      start: pointIn(sheet.current, event),
      client: { x: event.clientX, y: event.clientY },
      moved: false,
      handle: nearest(event, annotation, handle),
      span: span && { width: span.width, height: span.height },
      sheet: whole && { width: whole.width, height: whole.height },
    };
  };

  const press: Press = (event, annotation, handle) => {
    const arrow = arrows.get(event.key);
    if (!arrow) return;
    event.preventDefault();
    event.stopPropagation();
    if (annotation.kind === "text") {
      const grow = arrow.x + arrow.y > 0 ? 1 : -1;
      onMove(sizedText(annotation, annotation.size + grow * (event.shiftKey ? 4 : 1)), true);
      return;
    }
    const step = event.shiftKey ? 10 : 1;
    onMove(resized(annotation, handle, { x: (arrow.x * step) / size.width, y: (arrow.y * step) / size.height }, size), true);
  };

  return (
    <div ref={box} className="flex min-h-0 min-w-0 flex-1 overflow-auto p-1 [scrollbar-width:thin]">
      <div
        ref={sheet}
        onPointerDown={start}
        onPointerMove={drag}
        onPointerUp={release}
        onPointerCancel={release}
        onClick={click}
        style={{
          width: `calc(min(100%, ${Math.round((size.width * 4) / 3)}px) * ${zoomSteps[zoom]})`,
          aspectRatio: `${size.width} / ${size.height}`,
        }}
        className={cn(
          "@container relative m-auto shrink-0 overflow-hidden rounded-xs bg-white shadow-[0_1px_3px_oklch(0_0_0/12%)] ring-1 ring-black/5 select-none",
          pointers[tool],
        )}
      >
        <PagePicture page={page} sources={sources} size={size} room={room} zoom={zoomSteps[zoom]} />
        <CropShade crop={page.crop} size={size} />
        <EditCovers annotations={edited} page={size} />
        <ShapeLayer annotations={annotations} shape={draft} page={size} />
        {tool === "edit" && <LineLayer lines={lines} label={t.tools.edit} onLine={(line) => flushSync(() => onLine(line))} />}
        {annotations.map((annotation) => (
          <Item
            key={annotation.id}
            annotation={annotation}
            page={size}
            selected={annotation.id === selectedId}
            active={tool === "select" || annotation.id === selectedId || (writing && annotation.kind === "text")}
            hidden={typing?.id === annotation.id}
            onGrab={grab}
            onPull={pull}
            onPress={press}
            onTap={tapItem}
            onSelect={onSelect}
          />
        ))}
        {typing && <TextEditor key={typing.id} annotation={typing} page={size} across={across} input={input} onChange={onType} onDone={onTyped} />}
      </div>
    </div>
  );
}
