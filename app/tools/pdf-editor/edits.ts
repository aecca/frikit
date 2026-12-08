import type { Box, Point, Size } from "~/lib/geometry";
import type { PageLines, PdfLine } from "~/lib/mupdf/lines";
import { normalizeRotation } from "~/lib/pdf-edit";
import { baselineOf } from "./fonts";
import type { Annotation, TextAnnotation } from "./logic";

export type ViewLine = { key: string; box: Box; base: Point; line: PdfLine };

function turnedPoint(point: Point, rotation: number): Point {
  const turn = normalizeRotation(rotation);
  if (turn === 90) return { x: 1 - point.y, y: point.x };
  if (turn === 180) return { x: 1 - point.x, y: 1 - point.y };
  if (turn === 270) return { x: point.y, y: 1 - point.x };
  return point;
}

function turnedDirection([x, y]: [number, number], rotation: number): Point {
  const turn = normalizeRotation(rotation);
  if (turn === 90) return { x: -y, y: x };
  if (turn === 180) return { x: -x, y: -y };
  if (turn === 270) return { x: y, y: -x };
  return { x, y };
}

function shared(a: Box, b: Box) {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return width > 0 && height > 0 ? (width * height) / Math.max(1e-9, Math.min(a.width * a.height, b.width * b.height)) : 0;
}

export function viewLines(found: PageLines, rotation: number): ViewLine[] {
  return found.lines.flatMap((line, index) => {
    if (turnedDirection(line.dir, rotation).x < 0.99) return [];
    const a = turnedPoint({ x: line.box[0], y: line.box[1] }, rotation);
    const b = turnedPoint({ x: line.box[2], y: line.box[3] }, rotation);
    const box = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
    return [{ key: String(index), box, base: turnedPoint({ x: line.base[0], y: line.base[1] }, rotation), line }];
  });
}

export function uprightTurn(found: PageLines, rotation: number) {
  let best = { turn: 0, count: viewLines(found, rotation).length };
  for (const turn of [90, 180, 270]) {
    const count = viewLines(found, rotation + turn).length;
    if (count > best.count) best = { turn, count };
  }
  return best.turn;
}

export function uneditedLines(lines: ViewLine[], annotations: Annotation[]) {
  const areas = annotations.flatMap((annotation) => (annotation.kind === "text" && annotation.edit ? [annotation.edit.area] : []));
  return lines.filter((line) => !areas.some((area) => shared(area, line.box) > 0.5));
}

export function editOf(view: ViewLine, pageId: string, page: Size): TextAnnotation {
  const { line } = view;
  return {
    id: crypto.randomUUID(),
    kind: "text",
    pageId,
    x: view.base.x,
    y: view.base.y - (baselineOf(line.family) * line.size) / page.height,
    text: line.text,
    size: line.size,
    color: line.color,
    cover: false,
    font: line.family,
    bold: line.bold,
    italic: line.italic,
    align: "left",
    edit: { area: view.box, background: line.background, paint: line.overImage, similar: line.similar },
  };
}
