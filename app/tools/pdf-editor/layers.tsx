import { cn } from "cn";
import type { CSSProperties, KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import type { Box, Size } from "~/lib/geometry";
import { boundsOf, type Corner, type Handle, isLine, isVector, type Shape, type Vector } from "./document";
import type { ViewLine } from "./edits";
import type { Annotation, LineAnnotation, TextAnnotation } from "./logic";
import { ellipsePath, freehandPath, lineDrawing, markDrawing } from "./shapes";
import { TextLines, textBoxStyle, textSpot } from "./text-box";

export type Grab = (event: PointerEvent<Element>, annotation: Annotation) => void;
export type Pull = (event: PointerEvent<HTMLElement>, annotation: Annotation, handle: Handle) => void;
export type Press = (event: KeyboardEvent<HTMLElement>, annotation: Annotation, handle: Handle) => void;
export type Tap = (event: MouseEvent<HTMLElement>, annotation: Annotation) => void;

type Line = LineAnnotation;
type Texts = Messages["tools"]["pdf-editor"]["ui"];

const corners: Corner[] = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: 1, y: 1 },
];

const sides: Corner[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

const ends: Handle[] = [{ end: "from" }, { end: "to" }];

const order: Record<Vector["kind"], number> = {
  whiteout: 0,
  redact: 1,
  highlight: 2,
  rect: 3,
  ellipse: 3,
  line: 3,
  arrow: 3,
  draw: 3,
  mark: 4,
};

function reach(line: Line) {
  return Math.max(8, line.stroke / 2 + 6);
}

function areaOf(annotation: Exclude<Annotation, TextAnnotation>, page: Size): Box {
  const box = boundsOf(annotation);
  if (isLine(annotation)) {
    const marginX = reach(annotation) / page.width;
    const marginY = reach(annotation) / page.height;
    return { x: box.x - marginX, y: box.y - marginY, width: box.width + marginX * 2, height: box.height + marginY * 2 };
  }
  if (annotation.kind !== "draw") return box;
  return { ...box, width: Math.max(0.02, box.width), height: Math.max(0.02, box.height) };
}

function boxStyle(box: Box): CSSProperties {
  return { left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` };
}

export function erased(annotation: Annotation) {
  return annotation.kind === "text" && annotation.edit && !annotation.text.trim() ? annotation.edit.area : null;
}

function placeStyle(annotation: Annotation, page: Size): CSSProperties {
  const area = erased(annotation);
  if (area) return boxStyle(area);
  if (annotation.kind === "text") return textSpot(annotation, page);
  return boxStyle(areaOf(annotation, page));
}

export function handlesOf(annotation: Annotation): Handle[] {
  if (erased(annotation)) return [];
  if (annotation.kind === "text") return [{ x: 1, y: 1 }];
  if (isLine(annotation)) return ends;
  return annotation.kind === "image" || annotation.kind === "draw" || annotation.kind === "mark" ? corners : [...sides, ...corners];
}

export function keyHandle(annotation: Annotation): Handle {
  return isLine(annotation) ? { end: "to" } : { x: 1, y: 1 };
}

function handleName(handle: Handle) {
  return "end" in handle ? handle.end : `${handle.x},${handle.y}`;
}

function cursorOf(handle: Handle) {
  if ("end" in handle) return "cursor-move";
  if (handle.x === 0) return "cursor-ns-resize";
  if (handle.y === 0) return "cursor-ew-resize";
  return handle.x === handle.y ? "cursor-nwse-resize" : "cursor-nesw-resize";
}

function handleStyle(handle: Handle, annotation: Annotation, page: Size): CSSProperties {
  if ("end" in handle && isLine(annotation)) {
    const box = areaOf(annotation, page);
    const point = annotation[handle.end];
    return {
      left: `${((point.x - box.x) / box.width) * 100}%`,
      top: `${((point.y - box.y) / box.height) * 100}%`,
      transform: "translate(-50%, -50%)",
    };
  }
  if ("end" in handle) return {};
  const box = annotation.kind === "text" ? null : areaOf(annotation, page);
  const shift = (side: number, start: number, end: number) => (side < 0 && start < 0.02 ? "0%" : side > 0 && end > 0.98 ? "-100%" : "-50%");
  const x = box ? shift(handle.x, box.x, box.x + box.width) : "-50%";
  const y = box ? shift(handle.y, box.y, box.y + box.height) : "-50%";
  return { left: `${(handle.x + 1) * 50}%`, top: `${(handle.y + 1) * 50}%`, transform: `translate(${x}, ${y})` };
}

export function nearest(event: PointerEvent<HTMLElement>, annotation: Annotation, fallback: Handle) {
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

function Strokes({ d, color, width }: { d: string; color: string; width: number }) {
  return <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;
}

function VectorMark({ item, page }: { item: Vector; page: Size }) {
  switch (item.kind) {
    case "whiteout":
    case "redact":
    case "highlight": {
      const box = {
        x: Math.min(item.x, item.x + item.width) * page.width,
        y: Math.min(item.y, item.y + item.height) * page.height,
        width: Math.abs(item.width) * page.width,
        height: Math.abs(item.height) * page.height,
      };
      if (item.kind === "highlight") return <rect {...box} fill={item.color} fillOpacity={0.35} />;
      return <rect {...box} fill={item.kind === "redact" ? "#000000" : "#ffffff"} />;
    }
    case "rect":
    case "ellipse": {
      const box = {
        x: Math.min(item.x, item.x + item.width),
        y: Math.min(item.y, item.y + item.height),
        width: Math.abs(item.width),
        height: Math.abs(item.height),
      };
      const look = { fill: item.fill ?? "none", stroke: item.stroke > 0 ? item.color : "none", strokeWidth: item.stroke };
      if (item.kind === "ellipse") return <path d={ellipsePath(box, page)} {...look} />;
      return <rect x={box.x * page.width} y={box.y * page.height} width={box.width * page.width} height={box.height * page.height} {...look} />;
    }
    case "draw":
      return <Strokes d={freehandPath(item.points, page)} color={item.color} width={item.strokeWidth} />;
    default: {
      const drawing = isLine(item) ? lineDrawing(item.from, item.to, item.stroke, item.kind === "arrow", page) : markDrawing(item.mark, item, page);
      return (
        <>
          {drawing.fills.map((d) => (
            <path key={d} d={d} fill={item.color} />
          ))}
          {drawing.strokes.map((stroke) => (
            <Strokes key={stroke.d} d={stroke.d} color={item.color} width={stroke.width} />
          ))}
        </>
      );
    }
  }
}

export function EditCovers({ annotations, page }: { annotations: TextAnnotation[]; page: Size }) {
  return annotations.map((annotation) => {
    if (!annotation.edit) return null;
    const { area, background } = annotation.edit;
    const bleed = { x: 1 / page.width, y: 1 / page.height };
    return (
      <span
        key={annotation.id}
        aria-hidden
        className="pointer-events-none absolute"
        style={{ ...boxStyle({ x: area.x - bleed.x, y: area.y - bleed.y, width: area.width + bleed.x * 2, height: area.height + bleed.y * 2 }), backgroundColor: background }}
      />
    );
  });
}

export function LineLayer({ lines, label, onLine }: { lines: ViewLine[]; label: string; onLine: (line: ViewLine) => void }) {
  return lines.map((line) => (
    <button
      key={line.key}
      type="button"
      aria-label={`${label}: ${line.line.text}`}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={() => onLine(line)}
      style={boxStyle({ x: line.box.x - 0.004, y: line.box.y - 0.003, width: line.box.width + 0.008, height: line.box.height + 0.006 })}
      className="absolute cursor-text touch-manipulation rounded-xs outline-offset-1 hover:bg-brand/10 hover:ring-1 hover:ring-brand/60 focus-visible:bg-brand/10 focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:bg-brand/8"
    />
  ));
}

export function ShapeLayer({ annotations, shape, page }: { annotations: Annotation[]; shape: Shape | null; page: Size }) {
  const vectors = annotations
    .filter(isVector)
    .map((item, index) => ({ item, index }))
    .sort((a, b) => order[a.item.kind] - order[b.item.kind] || a.index - b.index);
  return (
    <svg
      viewBox={`0 0 ${page.width} ${page.height}`}
      preserveAspectRatio="none"
      aria-hidden
      className="pointer-events-none absolute inset-0 size-full"
    >
      {vectors.map(({ item }) => (
        <VectorMark key={item.id} item={item} page={page} />
      ))}
      {shape && <VectorMark item={shape} page={page} />}
    </svg>
  );
}

function LineHit({ line, page, onGrab }: { line: Line; page: Size; onGrab: Grab }) {
  const box = areaOf(line, page);
  const left = box.x * page.width;
  const top = box.y * page.height;
  return (
    <svg
      viewBox={`${left} ${top} ${box.width * page.width} ${box.height * page.height}`}
      preserveAspectRatio="none"
      aria-hidden
      className="pointer-events-none absolute inset-0 size-full overflow-visible"
    >
      <path
        d={`M${line.from.x * page.width} ${line.from.y * page.height}L${line.to.x * page.width} ${line.to.y * page.height}`}
        stroke="transparent"
        strokeWidth={reach(line) * 2}
        strokeLinecap="round"
        className="pointer-events-auto [pointer-events:stroke]"
        onPointerDown={(event) => onGrab(event, line)}
      />
    </svg>
  );
}

function ItemContent({ annotation }: { annotation: Annotation }) {
  if (annotation.kind === "image") {
    return <img src={annotation.dataUrl} alt="" draggable={false} className="pointer-events-none size-full object-contain" />;
  }
  return annotation.kind === "text" ? <TextLines annotation={annotation} /> : null;
}

function ResizeHandle({
  annotation,
  handle,
  page,
  onPull,
  onPress,
}: {
  annotation: Annotation;
  handle: Handle;
  page: Size;
  onPull: Pull;
  onPress: Press;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  const look = cn(
    "pointer-events-auto absolute size-3 touch-none rounded-full border-2 border-brand bg-white shadow-xs before:absolute before:-inset-1.5 before:content-[''] pointer-coarse:size-5 pointer-coarse:before:-inset-2.5",
    cursorOf(handle),
  );
  const style = handleStyle(handle, annotation, page);
  if (handleName(handle) === handleName(keyHandle(annotation))) {
    return (
      <button
        type="button"
        data-handle=""
        aria-label={t.resize}
        title={t.resize}
        onPointerDown={(event) => onPull(event, annotation, handle)}
        onKeyDown={(event) => onPress(event, annotation, handle)}
        style={style}
        className={cn(look, "outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring")}
      />
    );
  }
  return <span aria-hidden data-handle="" onPointerDown={(event) => onPull(event, annotation, handle)} style={style} className={look} />;
}

export function itemLabel(annotation: Annotation, t: Texts) {
  if (annotation.kind === "text" && annotation.edit) return t.items.edited;
  return annotation.kind === "image" && annotation.signature ? t.items.signature : t.items[annotation.kind];
}

export function Item({
  annotation,
  page,
  selected,
  active,
  hidden,
  onGrab,
  onPull,
  onPress,
  onTap,
  onSelect,
}: {
  annotation: Annotation;
  page: Size;
  selected: boolean;
  active: boolean;
  hidden: boolean;
  onGrab: Grab;
  onPull: Pull;
  onPress: Press;
  onTap: Tap;
  onSelect: (id: string) => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  if (hidden || (isVector(annotation) && !active && !selected)) return null;
  const area = erased(annotation);
  const text = annotation.kind === "text" && !area ? annotation : null;
  const line = isLine(annotation) ? annotation : null;
  return (
    <div style={placeStyle(annotation, page)} className="pointer-events-none absolute">
      <button
        type="button"
        data-annotation=""
        inert={!active}
        aria-label={text ? undefined : area ? `${itemLabel(annotation, t)}: ${t.erasedLine}` : itemLabel(annotation, t)}
        onPointerDown={line ? undefined : (event) => onGrab(event, annotation)}
        onClick={(event) => onTap(event, annotation)}
        onFocus={() => onSelect(annotation.id)}
        style={text ? textBoxStyle(text, page) : undefined}
        className={cn(
          "rounded-xs outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
          active && !line ? "pointer-events-auto touch-none" : "pointer-events-none",
          active && (text || area ? "cursor-text" : "cursor-move"),
          selected ? "ring-2 ring-brand" : active && "hover:ring-1 hover:ring-foreground/30",
          text ? "block" : "absolute inset-0 overflow-hidden",
          text?.cover && "bg-white",
          line && "ring-0 hover:ring-0",
        )}
      >
        <ItemContent annotation={annotation} />
      </button>
      {line && active && <LineHit line={line} page={page} onGrab={onGrab} />}
      {selected &&
        handlesOf(annotation).map((handle) => (
          <ResizeHandle
            key={handleName(handle)}
            annotation={annotation}
            handle={handle}
            page={page}
            onPull={onPull}
            onPress={onPress}
          />
        ))}
    </div>
  );
}
