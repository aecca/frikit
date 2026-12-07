import { cn } from "cn";
import { type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { FileDrop } from "~/components/file-drop";
import {
  EraserIcon,
  HighlighterIcon,
  ImagePlusIcon,
  MousePointer2Icon,
  PenToolIcon,
  Redo2Icon,
  SquareIcon,
  TypeIcon,
  Undo2Icon,
  ZoomInIcon,
  ZoomOutIcon,
} from "~/components/icons";
import { PageThumbnail, usePagePreview } from "~/components/pdf-pages";
import { Button } from "~/components/ui/button";
import { toggleVariants } from "~/components/ui/toggle-variants";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { Tip } from "~/components/ui/tooltip";
import { CanvasBar } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { formatBytes } from "~/lib/files";
import type { Box, Point, Size } from "~/lib/geometry";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { normalizeRotation } from "~/lib/pdf-edit";
import {
  drawBounds,
  finishShape,
  growShape,
  type Handle,
  isShape,
  newShape,
  newText,
  resized,
  type Shape,
  shifted,
  sizedText,
  type Style,
  zoomSteps,
} from "./document";
import { type Annotation, clampCrop, type CropMargins, type EditorTool, type PageItem, type TextAnnotation } from "./logic";
import { pageSize, type SourcePages, sourceOf } from "./raster";

type Move = { origin: Annotation; start: Point; moved: boolean; handle?: Handle; span?: Size; sheet?: Size };
type Grab = (event: PointerEvent<HTMLButtonElement>, annotation: Annotation) => void;
type Pull = (event: PointerEvent<HTMLElement>, annotation: Annotation, handle: Handle) => void;
type Press = (event: KeyboardEvent<HTMLButtonElement>, annotation: Annotation) => void;

const modes = [
  { id: "select", icon: MousePointer2Icon },
  { id: "text", icon: TypeIcon },
  { id: "highlight", icon: HighlighterIcon },
  { id: "redact", icon: EraserIcon },
  { id: "rect", icon: SquareIcon },
  { id: "draw", icon: PenToolIcon },
] as const;

const toolIds = new Set<string>(modes.map((mode) => mode.id));

const corners: Handle[] = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: 1, y: 1 },
];

const sides: Handle[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

const arrows = new Map<string, Point>([
  ["ArrowLeft", { x: -1, y: 0 }],
  ["ArrowRight", { x: 1, y: 0 }],
  ["ArrowUp", { x: 0, y: -1 }],
  ["ArrowDown", { x: 0, y: 1 }],
]);

const toolLook =
  "gap-1.5 text-muted-foreground @max-4xl/canvas:px-0 hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs aria-pressed:ring-1 aria-pressed:ring-foreground/10 dark:aria-pressed:bg-white/12";

const pointers: Record<EditorTool, string> = {
  select: "cursor-default touch-manipulation",
  text: "cursor-text touch-manipulation",
  highlight: "cursor-crosshair touch-none",
  redact: "cursor-crosshair touch-none",
  rect: "cursor-crosshair touch-none",
  draw: "cursor-crosshair touch-none",
};

function isTool(value: string | undefined): value is EditorTool {
  return value !== undefined && toolIds.has(value);
}

function pointIn(element: HTMLElement | null, event: { clientX: number; clientY: number }): Point {
  const rect = element?.getBoundingClientRect();
  if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
  return {
    x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
    y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
  };
}

function boxOf(annotation: Exclude<Annotation, TextAnnotation>): Box {
  if (annotation.kind !== "draw") return annotation;
  const box = drawBounds(annotation);
  return { ...box, width: Math.max(0.02, box.width), height: Math.max(0.02, box.height) };
}

function placeStyle(annotation: Annotation, size: Size): CSSProperties {
  if (annotation.kind === "text") {
    const pad = (3 / size.width) * 100;
    return { left: `calc(${annotation.x * 100}% - ${pad}cqw)`, top: `calc(${annotation.y * 100}% - ${pad}cqw)` };
  }
  const box = boxOf(annotation);
  return { left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` };
}

function textStyle(annotation: Annotation, size: Size): CSSProperties | undefined {
  if (annotation.kind !== "text") return undefined;
  const pad = (3 / size.width) * 100;
  return { padding: `${pad}cqw`, fontSize: `max(9px, ${(annotation.size / size.width) * 100}cqw)`, color: annotation.color };
}

function itemLook(annotation: Annotation, selected: boolean, editing: boolean) {
  const text = annotation.kind === "text" ? annotation : null;
  return cn(
    "rounded-xs outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
    editing ? "pointer-events-auto cursor-move touch-none" : "pointer-events-none",
    selected ? "ring-2 ring-brand" : editing && "hover:ring-1 hover:ring-foreground/30",
    text ? "block text-left leading-[1.25] whitespace-pre [font-family:Helvetica,Arial,sans-serif]" : "absolute inset-0 overflow-hidden",
    text?.cover && "bg-white",
  );
}

function handlesOf(annotation: Annotation) {
  if (annotation.kind === "text") return [{ x: 1, y: 1 } satisfies Handle];
  return annotation.kind === "image" || annotation.kind === "draw" ? corners : [...sides, ...corners];
}

function nearest(event: PointerEvent<HTMLElement>, annotation: Annotation, fallback: Handle) {
  const handles = handlesOf(annotation);
  const spots = event.currentTarget.parentElement?.querySelectorAll("[data-handle]") ?? [];
  let best = fallback;
  let gap = Number.POSITIVE_INFINITY;
  spots.forEach((spot, index) => {
    const rect = spot.getBoundingClientRect();
    const distance = Math.hypot(rect.left + rect.width / 2 - event.clientX, rect.top + rect.height / 2 - event.clientY);
    if (distance < gap && handles[index]) {
      gap = distance;
      best = handles[index];
    }
  });
  return best;
}

function cursorOf(handle: Handle) {
  if (handle.x === 0) return "cursor-ns-resize";
  if (handle.y === 0) return "cursor-ew-resize";
  return handle.x === handle.y ? "cursor-nwse-resize" : "cursor-nesw-resize";
}

function handleStyle(handle: Handle, annotation: Annotation): CSSProperties {
  const box = annotation.kind === "text" ? null : boxOf(annotation);
  const shift = (side: number, start: number, end: number) => (side < 0 && start < 0.02 ? "0%" : side > 0 && end > 0.98 ? "-100%" : "-50%");
  const x = box ? shift(handle.x, box.x, box.x + box.width) : "-50%";
  const y = box ? shift(handle.y, box.y, box.y + box.height) : "-50%";
  return { left: `${(handle.x + 1) * 50}%`, top: `${(handle.y + 1) * 50}%`, transform: `translate(${x}, ${y})` };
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

export function EditorBar({
  tool,
  canUndo,
  canRedo,
  zoom,
  onTool,
  onImage,
  onUndo,
  onRedo,
  onZoom,
}: {
  tool: EditorTool;
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  onTool: (tool: EditorTool) => void;
  onImage: (file: File) => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoom: (zoom: number) => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-x-2 gap-y-2">
      <ToolRow tool={tool} onTool={onTool} onImage={onImage} />
      <div className="ml-auto flex items-center">
        <Tip label={t.undo} shortcut="mod+z">
          <Button variant="ghost" size="icon-sm" aria-label={t.undo} disabled={!canUndo} onClick={onUndo}>
            <Undo2Icon />
          </Button>
        </Tip>
        <Tip label={t.redo} shortcut="mod+shift+z">
          <Button variant="ghost" size="icon-sm" aria-label={t.redo} disabled={!canRedo} onClick={onRedo}>
            <Redo2Icon />
          </Button>
        </Tip>
        <Tip label={t.zoomOut}>
          <Button variant="ghost" size="icon-sm" aria-label={t.zoomOut} disabled={zoom === 0} onClick={() => onZoom(zoom - 1)} className="ml-1">
            <ZoomOutIcon />
          </Button>
        </Tip>
        <span className="w-10 text-center text-xs text-muted-foreground tabular-nums @max-md/canvas:hidden">
          {Math.round(zoomSteps[zoom] * 100)}%
        </span>
        <Tip label={t.zoomIn}>
          <Button variant="ghost" size="icon-sm" aria-label={t.zoomIn} disabled={zoom === zoomSteps.length - 1} onClick={() => onZoom(zoom + 1)}>
            <ZoomInIcon />
          </Button>
        </Tip>
      </div>
    </div>
  );
}

function ToolRow({ tool, onTool, onImage }: { tool: EditorTool; onTool: (tool: EditorTool) => void; onImage: (file: File) => void }) {
  const t = useMessages().tools["pdf-editor"].ui;
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap items-center gap-0.5">
      <ToggleGroup
        aria-label={t.toolbar}
        value={[tool]}
        onValueChange={(value) => {
          const [next] = value;
          if (isTool(next)) onTool(next);
        }}
        deselectable={false}
        size="sm"
        spacing={0.5}
        className="flex-wrap @max-4xl/canvas:gap-0"
      >
        {modes.map(({ id, icon: Icon }) => (
          <ToggleGroupItem key={id} value={id} aria-label={t.tools[id]} title={t.tools[id]} className={toolLook}>
            <Icon aria-hidden />
            <span className="@max-4xl/canvas:hidden">{t.tools[id]}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <button
        type="button"
        aria-label={t.tools.image}
        title={t.tools.image}
        onClick={() => input.current?.click()}
        className={cn(toggleVariants({ size: "sm" }), toolLook)}
      >
        <ImagePlusIcon aria-hidden />
        <span className="@max-4xl/canvas:hidden">{t.tools.image}</span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label={t.tools.image}
        tabIndex={-1}
        className="hidden"
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = "";
          if (chosen) onImage(chosen);
        }}
      />
    </div>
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

function ShapeMark({ shape }: { shape: Shape }) {
  if (shape.kind === "draw") {
    return (
      <polyline
        points={shape.points.map((point) => `${point.x * 1000},${point.y * 1000}`).join(" ")}
        fill="none"
        stroke={shape.color}
        strokeWidth={shape.strokeWidth * 1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }
  const box = {
    x: Math.min(shape.x, shape.x + shape.width) * 1000,
    y: Math.min(shape.y, shape.y + shape.height) * 1000,
    width: Math.abs(shape.width) * 1000,
    height: Math.abs(shape.height) * 1000,
  };
  if (shape.kind === "highlight") return <rect {...box} fill={shape.color} fillOpacity={0.35} />;
  if (shape.kind === "redact") return <rect {...box} fill="#000000" />;
  return <rect {...box} fill="none" stroke={shape.color} strokeWidth={3} />;
}

function ShapeLayer({ annotations, shape }: { annotations: Annotation[]; shape: Shape | null }) {
  const shapes = annotations.filter(isShape);
  const layered = [...shapes.filter((item) => item.kind === "redact"), ...shapes.filter((item) => item.kind !== "redact")];
  return (
    <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden className="pointer-events-none absolute inset-0 size-full">
      {layered.map((item) => (
        <ShapeMark key={item.id} shape={item} />
      ))}
      {shape && <ShapeMark shape={shape} />}
    </svg>
  );
}

function ItemContent({ annotation }: { annotation: Annotation }) {
  if (annotation.kind === "image") {
    return <img src={annotation.dataUrl} alt="" draggable={false} className="pointer-events-none size-full object-contain" />;
  }
  return annotation.kind === "text" ? annotation.text : null;
}

function ResizeHandle({ annotation, handle, onPull, onPress }: { annotation: Annotation; handle: Handle; onPull: Pull; onPress: Press }) {
  const t = useMessages().tools["pdf-editor"].ui;
  const look = cn(
    "pointer-events-auto absolute size-3 touch-none rounded-full border-2 border-brand bg-white shadow-xs before:absolute before:-inset-1.5 before:content-[''] pointer-coarse:size-5 pointer-coarse:before:-inset-2.5",
    cursorOf(handle),
  );
  const style = handleStyle(handle, annotation);
  if (handle.x === 1 && handle.y === 1) {
    return (
      <button
        type="button"
        data-handle=""
        aria-label={t.resize}
        title={t.resize}
        onPointerDown={(event) => onPull(event, annotation, handle)}
        onKeyDown={(event) => onPress(event, annotation)}
        style={style}
        className={cn(look, "outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring")}
      />
    );
  }
  return <span aria-hidden data-handle="" onPointerDown={(event) => onPull(event, annotation, handle)} style={style} className={look} />;
}

function Item({
  annotation,
  size,
  selected,
  editing,
  onGrab,
  onPull,
  onPress,
  onSelect,
}: {
  annotation: Annotation;
  size: Size;
  selected: boolean;
  editing: boolean;
  onGrab: Grab;
  onPull: Pull;
  onPress: Press;
  onSelect: (id: string) => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  if (isShape(annotation) && !editing && !selected) return null;
  return (
    <div style={placeStyle(annotation, size)} className="pointer-events-none absolute">
      <button
        type="button"
        data-annotation=""
        inert={!editing}
        aria-label={annotation.kind === "text" ? undefined : t.tools[annotation.kind]}
        onPointerDown={(event) => onGrab(event, annotation)}
        onFocus={() => onSelect(annotation.id)}
        style={textStyle(annotation, size)}
        className={itemLook(annotation, selected, editing)}
      >
        <ItemContent annotation={annotation} />
      </button>
      {selected &&
        handlesOf(annotation).map((handle) => (
          <ResizeHandle key={`${handle.x},${handle.y}`} annotation={annotation} handle={handle} onPull={onPull} onPress={onPress} />
        ))}
    </div>
  );
}

export function PageStage({
  page,
  sources,
  annotations,
  tool,
  style,
  selectedId,
  zoom,
  onSelect,
  onAdd,
  onMove,
}: {
  page: PageItem;
  sources: SourcePages;
  annotations: Annotation[];
  tool: EditorTool;
  style: Style;
  selectedId: string | null;
  zoom: number;
  onSelect: (id: string | null) => void;
  onAdd: (annotation: Annotation) => void;
  onMove: (annotation: Annotation, first: boolean) => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  const box = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const tap = useRef<Point | null>(null);
  const drawing = useRef<Shape | null>(null);
  const moving = useRef<Move | null>(null);
  const [shape, setShape] = useState<Shape | null>(null);
  const room = useWidth(box);
  const size = pageSize(page, sources);
  const editing = tool === "select";

  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const point = pointIn(sheet.current, event);
    if (tool === "text") {
      tap.current = point;
    } else if (tool === "select") {
      onSelect(null);
    } else {
      event.currentTarget.setPointerCapture(event.pointerId);
      drawing.current = newShape(tool, page.id, point, style);
      setShape(drawing.current);
    }
  }

  function reshaped(move: Move, delta: Point) {
    const { origin, handle, span, sheet: whole } = move;
    if (!handle) return shifted(origin, delta);
    if (origin.kind !== "text") return resized(origin, handle, delta, size);
    if (!span || !whole) return origin;
    const across = delta.x * whole.width;
    const down = delta.y * whole.height;
    const factor = 1 + (across * span.width + down * span.height) / (span.width ** 2 + span.height ** 2 || 1);
    return sizedText(origin, origin.size * factor);
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const move = moving.current;
    if (move) {
      const point = pointIn(sheet.current, event);
      onMove(reshaped(move, { x: point.x - move.start.x, y: point.y - move.start.y }), !move.moved);
      move.moved = true;
    } else if (drawing.current) {
      drawing.current = growShape(drawing.current, pointIn(sheet.current, event));
      setShape(drawing.current);
    }
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    const point = tap.current;
    const done = drawing.current && finishShape(drawing.current);
    tap.current = null;
    moving.current = null;
    drawing.current = null;
    setShape(null);
    if (event.type !== "pointerup") return;
    if (point) onAdd(newText(page.id, point, t.newText, style));
    if (done) onAdd(done);
  }

  const grab: Grab = (event, annotation) => {
    if (!editing || event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    onSelect(annotation.id);
    moving.current = { origin: annotation, start: pointIn(sheet.current, event), moved: false };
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
      moved: false,
      handle: nearest(event, annotation, handle),
      span: span && { width: span.width, height: span.height },
      sheet: whole && { width: whole.width, height: whole.height },
    };
  };

  const press: Press = (event, annotation) => {
    const arrow = arrows.get(event.key);
    if (!arrow) return;
    event.preventDefault();
    event.stopPropagation();
    if (annotation.kind === "text") {
      const grow = arrow.x + arrow.y > 0 ? 1 : -1;
      onMove(sizedText(annotation, annotation.size + grow * (event.shiftKey ? 4 : 1)), true);
      return;
    }
    const step = event.shiftKey ? 0.02 : 0.004;
    onMove(resized(annotation, { x: 1, y: 1 }, { x: arrow.x * step, y: arrow.y * step }, size), true);
  };

  return (
    <div ref={box} className="flex min-h-0 min-w-0 flex-1 overflow-auto p-1 [scrollbar-width:thin]">
      <div
        ref={sheet}
        onPointerDown={start}
        onPointerMove={drag}
        onPointerUp={release}
        onPointerCancel={release}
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
        <ShapeLayer annotations={annotations} shape={shape} />
        {annotations.map((annotation) => (
          <Item
            key={annotation.id}
            annotation={annotation}
            size={size}
            selected={annotation.id === selectedId}
            editing={editing}
            onGrab={grab}
            onPull={pull}
            onPress={press}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
}
