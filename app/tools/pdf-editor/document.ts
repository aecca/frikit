import { useReducer } from "react";
import type { Box, Point, Size } from "~/lib/geometry";
import { clamp } from "~/lib/math";
import { normalizeRotation } from "~/lib/pdf-edit";
import type { SavedDraft } from "./draft";
import {
  type Annotation,
  type BoxAnnotation,
  type CropMargins,
  type DrawAnnotation,
  type EditorTool,
  type ImageAnnotation,
  type PageItem,
  type PdfMeta,
  type TextAnnotation,
  zeroCrop,
} from "./logic";

export type Doc = { pages: PageItem[]; annotations: Annotation[]; meta: PdfMeta | null };
export type Step = (doc: Doc) => Doc;
export type Shape = BoxAnnotation | DrawAnnotation;
export type ShapeTool = Shape["kind"];
export type Style = { color: string; highlight: string; size: number; cover: boolean };
export type Look = { color: string; size: number; cover: boolean };
export type Mode = "commit" | "patch";
export type AnnotationChange = Partial<{
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  size: number;
  color: string;
  cover: boolean;
}>;
export type EncodedImage = { dataUrl: string; mime: ImageAnnotation["mime"]; width: number; height: number };
export type Handle = { x: -1 | 0 | 1; y: -1 | 0 | 1 };
export type Outcome =
  | { status: "idle" }
  | { status: "working" }
  | { status: "done"; doc: Doc; file: File; size: number }
  | { status: "failed"; doc: Doc };

type History = { past: Doc[]; doc: Doc; future: Doc[]; touched: boolean };
type Action = { type: Mode; step: Step } | { type: "undo" } | { type: "redo" };

const depth = 40;
const shapeKinds = new Set<string>(["highlight", "redact", "rect", "draw"]);
const smallest = 0.01;
const tiniest = 0.02;

export const defaultStyle: Style = { color: "#111111", highlight: "#fde047", size: 14, cover: false };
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

export function isShape(annotation: Annotation): annotation is Shape {
  return shapeKinds.has(annotation.kind);
}

export function addAnnotation(annotation: Annotation): Step {
  return (doc) => ({ ...doc, annotations: [...doc.annotations, annotation] });
}

export function removeAnnotation(id: string): Step {
  return (doc) => ({ ...doc, annotations: doc.annotations.filter((annotation) => annotation.id !== id) });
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

export function shifted(annotation: Annotation, delta: Point): Annotation {
  if (annotation.kind !== "draw") {
    const width = annotation.kind === "text" ? 0.04 : annotation.width;
    const height = annotation.kind === "text" ? 0.04 : annotation.height;
    return {
      ...annotation,
      x: clamp(annotation.x + delta.x, 0, Math.max(0, 1 - width)),
      y: clamp(annotation.y + delta.y, 0, Math.max(0, 1 - height)),
    };
  }
  const xs = annotation.points.map((point) => point.x);
  const ys = annotation.points.map((point) => point.y);
  const dx = Math.min(1 - Math.max(...xs), Math.max(-Math.min(...xs), delta.x));
  const dy = Math.min(1 - Math.max(...ys), Math.max(-Math.min(...ys), delta.y));
  return { ...annotation, points: annotation.points.map((point) => ({ x: point.x + dx, y: point.y + dy })) };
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
  return { id: crypto.randomUUID(), kind: "text", pageId, ...point, text, size: style.size, color: style.color, cover: style.cover };
}

export function newShape(tool: ShapeTool, pageId: string, point: Point, style: Style): Shape {
  const id = crypto.randomUUID();
  if (tool === "draw") return { id, kind: "draw", pageId, points: [point], color: style.color, strokeWidth: 2.5 };
  const color = tool === "highlight" ? style.highlight : tool === "redact" ? "#000000" : style.color;
  return { id, kind: tool, pageId, ...point, width: 0, height: 0, color };
}

export function growShape(shape: Shape, point: Point): Shape {
  if (shape.kind === "draw") return { ...shape, points: [...shape.points, point] };
  return { ...shape, width: point.x - shape.x, height: point.y - shape.y };
}

export function finishShape(shape: Shape): Shape | null {
  if (shape.kind === "draw") return shape.points.length >= 2 ? shape : null;
  const box: BoxAnnotation = {
    ...shape,
    x: Math.min(shape.x, shape.x + shape.width),
    y: Math.min(shape.y, shape.y + shape.height),
    width: Math.abs(shape.width),
    height: Math.abs(shape.height),
  };
  return box.width > 0.01 && box.height > 0.01 ? box : null;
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

function stretched(box: BoxAnnotation, handle: Handle, delta: Point): BoxAnnotation {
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

function scaled(item: ImageAnnotation | DrawAnnotation, handle: Handle, delta: Point, page: Size): Annotation {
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

export function resized(annotation: Annotation, handle: Handle, delta: Point, page: Size): Annotation {
  if (annotation.kind === "text") return annotation;
  if (annotation.kind === "image" || annotation.kind === "draw") return scaled(annotation, handle, delta, page);
  return stretched(annotation, handle, delta);
}

export function sizedText(text: TextAnnotation, size: number): TextAnnotation {
  return { ...text, size: clamp(Math.round(size), 6, 96) };
}

export function lookOf(item: Annotation): Look {
  return {
    color: item.kind === "image" ? "" : item.color,
    size: item.kind === "text" ? item.size : defaultStyle.size,
    cover: item.kind === "text" && item.cover,
  };
}

export function toolLook(style: Style, tool: EditorTool): Look {
  return { color: tool === "highlight" ? style.highlight : style.color, size: style.size, cover: style.cover };
}

export function restyle(style: Style, kind: Annotation["kind"] | EditorTool, change: Partial<Look>): Style {
  if (kind !== "highlight") return { ...style, ...change };
  return change.color ? { ...style, highlight: change.color } : style;
}

export function currentOutcome(outcome: Outcome, doc: Doc): Outcome {
  return "doc" in outcome && outcome.doc !== doc ? { status: "idle" } : outcome;
}
