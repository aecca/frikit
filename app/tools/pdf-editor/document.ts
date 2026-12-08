import { useReducer } from "react";
import type { Box, Point, Size } from "~/lib/geometry";
import { clamp } from "~/lib/math";
import { normalizeRotation } from "~/lib/pdf-edit";
import type { SavedDraft } from "./draft";
import type { FontFamily, TextAlign } from "./fonts";
import {
  type Annotation,
  type BoxAnnotation,
  type CropMargins,
  type DrawAnnotation,
  type EditorTool,
  type FrameAnnotation,
  type ImageAnnotation,
  type LineAnnotation,
  type MarkAnnotation,
  type PageItem,
  type PdfMeta,
  type ShapeKind,
  type TextAnnotation,
  zeroCrop,
} from "./logic";
import type { MarkKind } from "./shapes";

export type Doc = { pages: PageItem[]; annotations: Annotation[]; meta: PdfMeta | null };
export type Step = (doc: Doc) => Doc;
export type Shape = BoxAnnotation | FrameAnnotation | LineAnnotation | DrawAnnotation;
export type Vector = Shape | MarkAnnotation;
export type ShapeTool = BoxAnnotation["kind"] | ShapeKind | "draw";
export type Style = {
  color: string;
  highlight: string;
  size: number;
  cover: boolean;
  font: FontFamily;
  bold: boolean;
  italic: boolean;
  align: TextAlign;
  stroke: number;
  fill: string | null;
};
export type Look = Omit<Style, "highlight">;
export type Mode = "commit" | "patch";
export type AnnotationChange = Partial<{ x: number; y: number; width: number; height: number; text: string }>;
export type EncodedImage = { dataUrl: string; mime: ImageAnnotation["mime"]; width: number; height: number };
export type Corner = { x: -1 | 0 | 1; y: -1 | 0 | 1 };
export type Handle = Corner | { end: "from" | "to" };
export type Outcome =
  | { status: "idle" }
  | { status: "working" }
  | { status: "done"; doc: Doc; file: File; size: number }
  | { status: "failed"; doc: Doc };

type History = { past: Doc[]; doc: Doc; future: Doc[]; touched: boolean };
type Action = { type: Mode; step: Step } | { type: "undo" } | { type: "redo" };

const depth = 40;
const vectorKinds = new Set<string>(["highlight", "redact", "whiteout", "rect", "ellipse", "line", "arrow", "draw", "mark"]);
const smallest = 0.01;
const tiniest = 0.02;

export const defaultStyle: Style = {
  color: "#111111",
  highlight: "#fde047",
  size: 14,
  cover: false,
  font: "sans",
  bold: false,
  italic: false,
  align: "left",
  stroke: 2,
  fill: null,
};
export const zoomSteps = [0.5, 0.75, 1, 1.25, 1.5, 2];

function remember(past: Doc[], doc: Doc) {
  return [...past.slice(1 - depth), doc];
}

function historyReducer(state: History, action: Action): History {
  if (action.type === "undo") {
    const last = state.past.at(-1);
    if (!last) return state;
    return { past: state.past.slice(0, -1), doc: last, future: [state.doc, ...state.future].slice(0, depth), touched: true };
  }
  if (action.type === "redo") {
    const [next, ...rest] = state.future;
    if (!next) return state;
    return { past: remember(state.past, state.doc), doc: next, future: rest, touched: true };
  }
  const doc = action.step(state.doc);
  if (doc === state.doc) return state;
  if (action.type === "patch") return { ...state, doc, touched: true };
  return { past: remember(state.past, state.doc), doc, future: [], touched: true };
}

export function useDocHistory(initial: () => Doc, touched: boolean) {
  const [state, dispatch] = useReducer(historyReducer, undefined, () => ({ past: [], doc: initial(), future: [], touched }));
  return {
    doc: state.doc,
    touched: state.touched,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    commit: (step: Step) => dispatch({ type: "commit", step }),
    apply: (step: Step, mode: Mode) => dispatch({ type: mode, step }),
    undo: () => dispatch({ type: "undo" }),
    redo: () => dispatch({ type: "redo" }),
  };
}

export function initialDoc(sizes: Size[], draft?: SavedDraft): Doc {
  if (draft?.pages.length) return { pages: draft.pages, annotations: draft.annotations, meta: draft.meta };
  return {
    pages: sizes.map((_, index) => ({
      id: `base-${index}`,
      source: { kind: "base", sourceIndex: 0, pageIndex: index },
      rotation: 0,
      crop: zeroCrop,
    })),
    annotations: [],
    meta: null,
  };
}

export function isVector(annotation: Annotation): annotation is Vector {
  return vectorKinds.has(annotation.kind);
}

export function isLine(annotation: Annotation): annotation is LineAnnotation {
  return annotation.kind === "line" || annotation.kind === "arrow";
}

export function addAnnotation(annotation: Annotation): Step {
  return (doc) => ({ ...doc, annotations: [...doc.annotations, annotation] });
}

export function removeAnnotation(id: string): Step {
  return (doc) => (doc.annotations.some((annotation) => annotation.id === id) ? { ...doc, annotations: doc.annotations.filter((annotation) => annotation.id !== id) } : doc);
}

export function dropEmpty(id: string): Step {
  return (doc) => {
    const item = doc.annotations.find((annotation) => annotation.id === id);
    return item?.kind === "text" && !item.edit && !item.text.trim() ? removeAnnotation(id)(doc) : doc;
  };
}

export function changeAnnotation(id: string, change: AnnotationChange): Step {
  return (doc) => ({
    ...doc,
    annotations: doc.annotations.map((annotation) => (annotation.id === id ? ({ ...annotation, ...change } as Annotation) : annotation)),
  });
}

export function placeAnnotation(next: Annotation): Step {
  return (doc) => ({ ...doc, annotations: doc.annotations.map((annotation) => (annotation.id === next.id ? next : annotation)) });
}

function spread(values: number[], delta: number) {
  return Math.min(1 - Math.max(...values), Math.max(-Math.min(...values), delta));
}

export function shifted(annotation: Annotation, delta: Point): Annotation {
  if (annotation.kind === "draw") {
    const dx = spread(annotation.points.map((point) => point.x), delta.x);
    const dy = spread(annotation.points.map((point) => point.y), delta.y);
    return { ...annotation, points: annotation.points.map((point) => ({ x: point.x + dx, y: point.y + dy })) };
  }
  if (isLine(annotation)) {
    const dx = spread([annotation.from.x, annotation.to.x], delta.x);
    const dy = spread([annotation.from.y, annotation.to.y], delta.y);
    return { ...annotation, from: { x: annotation.from.x + dx, y: annotation.from.y + dy }, to: { x: annotation.to.x + dx, y: annotation.to.y + dy } };
  }
  const width = annotation.kind === "text" ? 0.04 : annotation.width;
  const height = annotation.kind === "text" ? 0.04 : annotation.height;
  return {
    ...annotation,
    x: clamp(annotation.x + delta.x, 0, Math.max(0, 1 - width)),
    y: clamp(annotation.y + delta.y, 0, Math.max(0, 1 - height)),
  };
}

export function copyOf(annotation: Annotation, pageId: string, delta: Point): Annotation {
  const copy = { ...annotation, id: crypto.randomUUID(), pageId };
  if (copy.kind === "text") delete copy.edit;
  return shifted(copy, delta);
}

export function changePage(id: string, change: (page: PageItem) => PageItem): Step {
  return (doc) => ({ ...doc, pages: doc.pages.map((page) => (page.id === id ? change(page) : page)) });
}

export function rotatePage(delta: number) {
  return (page: PageItem): PageItem => ({ ...page, rotation: normalizeRotation(page.rotation + delta) });
}

export function insertPageAfter(id: string, page: PageItem): Step {
  return (doc) => ({ ...doc, pages: doc.pages.toSpliced(doc.pages.findIndex((item) => item.id === id) + 1, 0, page) });
}

export function appendPages(pages: PageItem[]): Step {
  return (doc) => ({ ...doc, pages: [...doc.pages, ...pages] });
}

export function removePage(id: string): Step {
  return (doc) =>
    doc.pages.length <= 1
      ? doc
      : {
          ...doc,
          pages: doc.pages.filter((page) => page.id !== id),
          annotations: doc.annotations.filter((annotation) => annotation.pageId !== id),
        };
}

export function cropEveryPage(crop: CropMargins): Step {
  return (doc) => ({ ...doc, pages: doc.pages.map((page) => ({ ...page, crop: { ...crop } })) });
}

export function setMeta(meta: PdfMeta): Step {
  return (doc) => ({ ...doc, meta });
}

export function sourcePages(source: number, count: number): PageItem[] {
  return Array.from({ length: count }, (_, pageIndex): PageItem => ({
    id: `extra-${source}-${pageIndex}-${crypto.randomUUID()}`,
    source: { kind: "base", sourceIndex: source, pageIndex },
    rotation: 0,
    crop: zeroCrop,
  }));
}

export function blankPage(size: Size): PageItem {
  return {
    id: `blank-${crypto.randomUUID()}`,
    source: { kind: "blank", width: size.width, height: size.height },
    rotation: 0,
    crop: zeroCrop,
  };
}

export function newText(pageId: string, point: Point, text: string, style: Style): TextAnnotation {
  const { size, color, cover, font, bold, italic, align } = style;
  return { id: crypto.randomUUID(), kind: "text", pageId, ...point, text, size, color, cover, font, bold, italic, align };
}

export function textAt(pageId: string, point: Point, text: string, style: Style, page: Size): TextAnnotation {
  const lift = (style.size * 0.625) / page.height;
  return newText(pageId, { x: point.x, y: Math.max(0, point.y - lift) }, text, style);
}

export function newShape(tool: ShapeTool, pageId: string, point: Point, style: Style): Shape {
  const id = crypto.randomUUID();
  if (tool === "draw") return { id, kind: "draw", pageId, points: [point], color: style.color, strokeWidth: style.stroke };
  if (tool === "line" || tool === "arrow") return { id, kind: tool, pageId, from: point, to: point, color: style.color, stroke: style.stroke };
  if (tool === "rect" || tool === "ellipse") return { id, kind: tool, pageId, ...point, width: 0, height: 0, color: style.color, fill: style.fill, stroke: style.stroke };
  const color = tool === "highlight" ? style.highlight : tool === "redact" ? "#000000" : "#ffffff";
  return { id, kind: tool, pageId, ...point, width: 0, height: 0, color };
}

export function growShape(shape: Shape, point: Point): Shape {
  if (shape.kind === "draw") return { ...shape, points: [...shape.points, point] };
  if (isLine(shape)) return { ...shape, to: point };
  return { ...shape, width: point.x - shape.x, height: point.y - shape.y };
}

export function finishShape(shape: Shape): Shape | null {
  if (shape.kind === "draw") return shape.points.length >= 2 ? shape : null;
  if (isLine(shape)) return Math.hypot(shape.to.x - shape.from.x, shape.to.y - shape.from.y) > smallest ? shape : null;
  const box = {
    ...shape,
    x: Math.min(shape.x, shape.x + shape.width),
    y: Math.min(shape.y, shape.y + shape.height),
    width: Math.abs(shape.width),
    height: Math.abs(shape.height),
  };
  return box.width > smallest && box.height > smallest ? box : null;
}

function centered(center: Point, width: number, height: number) {
  return { x: clamp(center.x - width / 2, 0, Math.max(0, 1 - width)), y: clamp(center.y - height / 2, 0, Math.max(0, 1 - height)), width, height };
}

export function newMark(mark: MarkKind, pageId: string, center: Point, page: Size, style: Style): MarkAnnotation {
  const side = Math.max(6, style.size);
  return { id: crypto.randomUUID(), kind: "mark", pageId, mark, ...centered(center, side / page.width, side / page.height), color: style.color };
}

export function newImage(image: EncodedImage, pageId: string, page: Size): ImageAnnotation {
  const aspect = (image.height / image.width) * (page.width / page.height);
  const height = Math.min(0.85, 0.34 * aspect);
  const width = height === 0.85 ? height / aspect : 0.34;
  return {
    id: crypto.randomUUID(),
    kind: "image",
    pageId,
    x: Math.max(0.04, (1 - width) / 2),
    y: Math.max(0.04, (1 - height) / 2),
    width,
    height,
    dataUrl: image.dataUrl,
    mime: image.mime,
  };
}

export function newSignature(image: EncodedImage, pageId: string, center: Point, page: Size): ImageAnnotation {
  let width = clamp(page.width * 0.3, 90, 200);
  let height = (width * image.height) / image.width;
  const tallest = page.height * 0.3;
  if (height > tallest) {
    width = (width * tallest) / height;
    height = tallest;
  }
  return { id: crypto.randomUUID(), kind: "image", pageId, ...centered(center, width / page.width, height / page.height), dataUrl: image.dataUrl, mime: image.mime, signature: true };
}

export function resizedImage(image: ImageAnnotation, percent: number): AnnotationChange {
  const ratio = image.height / Math.max(0.01, image.width);
  const height = Math.min(0.95, (percent / 100) * ratio);
  const width = height / ratio;
  return {
    width,
    height,
    x: Math.min(image.x, Math.max(0, 1 - width)),
    y: Math.min(image.y, Math.max(0, 1 - height)),
  };
}

export function drawBounds(draw: DrawAnnotation): Box {
  const xs = draw.points.map((point) => point.x);
  const ys = draw.points.map((point) => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

export function boundsOf(annotation: Exclude<Annotation, TextAnnotation>): Box {
  if (annotation.kind === "draw") return drawBounds(annotation);
  if (isLine(annotation)) {
    const x = Math.min(annotation.from.x, annotation.to.x);
    const y = Math.min(annotation.from.y, annotation.to.y);
    return { x, y, width: Math.abs(annotation.to.x - annotation.from.x), height: Math.abs(annotation.to.y - annotation.from.y) };
  }
  return annotation;
}

function stretched(box: BoxAnnotation | FrameAnnotation, handle: Corner, delta: Point): Annotation {
  let left = box.x;
  let top = box.y;
  let right = box.x + box.width;
  let bottom = box.y + box.height;
  if (handle.x < 0) left = clamp(left + delta.x, 0, right - smallest);
  if (handle.x > 0) right = clamp(right + delta.x, left + smallest, 1);
  if (handle.y < 0) top = clamp(top + delta.y, 0, bottom - smallest);
  if (handle.y > 0) bottom = clamp(bottom + delta.y, top + smallest, 1);
  return { ...box, x: left, y: top, width: right - left, height: bottom - top };
}

function scaled(item: ImageAnnotation | DrawAnnotation | MarkAnnotation, handle: Corner, delta: Point, page: Size): Annotation {
  const box = item.kind === "draw" ? drawBounds(item) : item;
  const across = handle.x || 1;
  const down = handle.y || 1;
  const width = box.width * page.width;
  const height = box.height * page.height;
  const reach = width * width + height * height;
  if (reach === 0) return item;
  const wanted = 1 + (delta.x * page.width * across * width + delta.y * page.height * down * height) / reach;
  const anchor = { x: across > 0 ? box.x : box.x + box.width, y: down > 0 ? box.y : box.y + box.height };
  const roomX = across > 0 ? 1 - box.x : box.x + box.width;
  const roomY = down > 0 ? 1 - box.y : box.y + box.height;
  const most = Math.min(box.width > 0 ? roomX / box.width : Infinity, box.height > 0 ? roomY / box.height : Infinity);
  const least = Math.min(1, tiniest / Math.max(box.width, box.height));
  const factor = clamp(wanted, least, Math.max(least, most));
  const move = (point: Point) => ({ x: anchor.x + (point.x - anchor.x) * factor, y: anchor.y + (point.y - anchor.y) * factor });
  if (item.kind === "draw") return { ...item, points: item.points.map(move) };
  return { ...item, ...move(item), width: item.width * factor, height: item.height * factor };
}

function pinned(point: Point) {
  return { x: clamp(point.x, 0, 1), y: clamp(point.y, 0, 1) };
}

export function resized(annotation: Annotation, handle: Handle, delta: Point, page: Size): Annotation {
  if (annotation.kind === "text") return annotation;
  if (isLine(annotation)) {
    if (!("end" in handle)) return annotation;
    const end = annotation[handle.end];
    return { ...annotation, [handle.end]: pinned({ x: end.x + delta.x, y: end.y + delta.y }) };
  }
  if ("end" in handle) return annotation;
  if (annotation.kind === "image" || annotation.kind === "draw" || annotation.kind === "mark") return scaled(annotation, handle, delta, page);
  return stretched(annotation, handle, delta);
}

export function sizedText(text: TextAnnotation, size: number): TextAnnotation {
  return { ...text, size: clamp(Math.round(size), 6, 96) };
}

export function lookOf(item: Annotation): Look {
  const base: Look = { ...defaultStyle, color: "" };
  switch (item.kind) {
    case "text":
      return { ...base, color: item.color, size: item.size, cover: item.cover, font: item.font, bold: item.bold, italic: item.italic, align: item.align };
    case "rect":
    case "ellipse":
      return { ...base, color: item.color, stroke: item.stroke, fill: item.fill };
    case "line":
    case "arrow":
      return { ...base, color: item.color, stroke: item.stroke };
    case "draw":
      return { ...base, color: item.color, stroke: item.strokeWidth };
    case "image":
      return base;
    default:
      return { ...base, color: item.color };
  }
}

export function toolLook(style: Style, tool: EditorTool): Look {
  const { highlight, ...look } = style;
  return tool === "highlight" ? { ...look, color: highlight } : look;
}

export function restyle(style: Style, kind: Annotation["kind"] | EditorTool, change: Partial<Look>): Style {
  if (kind === "whiteout" || kind === "redact" || kind === "image") return style;
  if (kind !== "highlight") return { ...style, ...change };
  return change.color ? { ...style, highlight: change.color } : style;
}

export function restyled(item: Annotation, change: Partial<Look>): Annotation {
  switch (item.kind) {
    case "text": {
      const { color = item.color, size = item.size, cover = item.cover, font = item.font, bold = item.bold, italic = item.italic, align = item.align } = change;
      return { ...item, color, size: clamp(Math.round(size), 6, 96), cover, font, bold, italic, align };
    }
    case "rect":
    case "ellipse":
      return { ...item, color: change.color ?? item.color, stroke: change.stroke ?? item.stroke, fill: change.fill === undefined ? item.fill : change.fill };
    case "line":
    case "arrow":
      return { ...item, color: change.color ?? item.color, stroke: change.stroke ?? item.stroke };
    case "draw":
      return { ...item, color: change.color ?? item.color, strokeWidth: change.stroke ?? item.strokeWidth };
    case "mark":
    case "highlight":
      return { ...item, color: change.color ?? item.color };
    default:
      return item;
  }
}

export function currentOutcome(outcome: Outcome, doc: Doc): Outcome {
  return "doc" in outcome && outcome.doc !== doc ? { status: "idle" } : outcome;
}
