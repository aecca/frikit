import type { Box, Point, Size } from "~/lib/geometry";

export type MarkKind = "check" | "cross" | "dot";
export type Stroke = { d: string; width: number };
export type Drawing = { strokes: Stroke[]; fills: string[] };

const round = (value: number) => Math.round(value * 100) / 100;

function at(point: Point, page: Size): Point {
  return { x: point.x * page.width, y: point.y * page.height };
}

function polyline(points: Point[]) {
  return points.map((point, index) => `${index === 0 ? "M" : "L"}${round(point.x)} ${round(point.y)}`).join("");
}

export function ellipsePath(box: Box, page: Size) {
  const rx = (box.width * page.width) / 2;
  const ry = (box.height * page.height) / 2;
  const cx = box.x * page.width + rx;
  const cy = box.y * page.height + ry;
  return `M${round(cx - rx)} ${round(cy)}A${round(rx)} ${round(ry)} 0 1 0 ${round(cx + rx)} ${round(cy)}A${round(rx)} ${round(ry)} 0 1 0 ${round(cx - rx)} ${round(cy)}Z`;
}

export function arrowHead(stroke: number) {
  const length = stroke * 3 + 6;
  return { length, half: length * 0.5 };
}

export function lineDrawing(from: Point, to: Point, stroke: number, arrow: boolean, page: Size): Drawing {
  const start = at(from, page);
  const end = at(to, page);
  const span = Math.hypot(end.x - start.x, end.y - start.y);
  if (!arrow || span === 0) return { strokes: [{ d: polyline([start, end]), width: stroke }], fills: [] };
  const { length, half } = arrowHead(stroke);
  const along = { x: (end.x - start.x) / span, y: (end.y - start.y) / span };
  const across = { x: -along.y, y: along.x };
  const head = Math.min(length, span);
  const base = { x: end.x - along.x * head, y: end.y - along.y * head };
  const stop = Math.max(0, span - head * 0.8);
  const shaft = { x: start.x + along.x * stop, y: start.y + along.y * stop };
  const wing = head * (half / length);
  const left = { x: base.x + across.x * wing, y: base.y + across.y * wing };
  const right = { x: base.x - across.x * wing, y: base.y - across.y * wing };
  return { strokes: stop > 0 ? [{ d: polyline([start, shaft]), width: stroke }] : [], fills: [`${polyline([end, left, right])}Z`] };
}

export function markDrawing(mark: MarkKind, box: Box, page: Size): Drawing {
  const side = Math.min(box.width * page.width, box.height * page.height);
  const left = box.x * page.width + (box.width * page.width - side) / 2;
  const top = box.y * page.height + (box.height * page.height - side) / 2;
  const spot = (u: number, v: number) => ({ x: left + u * side, y: top + v * side });
  const width = side * 0.13;
  if (mark === "dot") {
    const r = round(side * 0.3);
    const center = spot(0.5, 0.5);
    return {
      strokes: [],
      fills: [`M${round(center.x - r)} ${round(center.y)}A${r} ${r} 0 1 0 ${round(center.x + r)} ${round(center.y)}A${r} ${r} 0 1 0 ${round(center.x - r)} ${round(center.y)}Z`],
    };
  }
  if (mark === "cross") {
    return {
      strokes: [
        { d: polyline([spot(0.2, 0.2), spot(0.8, 0.8)]), width },
        { d: polyline([spot(0.8, 0.2), spot(0.2, 0.8)]), width },
      ],
      fills: [],
    };
  }
  return { strokes: [{ d: polyline([spot(0.14, 0.54), spot(0.4, 0.8), spot(0.86, 0.22)]), width }], fills: [] };
}

export function freehandPath(points: Point[], page: Size) {
  return polyline(points.map((point) => at(point, page)));
}
