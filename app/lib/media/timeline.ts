import type { Size } from "~/lib/geometry";

export type Span = [start: number, end: number];
export type Edge = 0 | 1;

export const step = 0.1;

export function snap(seconds: number) {
  return Math.round(seconds / step) * step;
}

export function timeAt(x: number, width: number, duration: number) {
  if (width <= 0) return 0;
  return Math.min(duration, Math.max(0, (x / width) * duration));
}

export function limitSpan([start, end]: Span, duration: number, maxLength = Infinity, moved: Edge = 0, minLength = step): Span {
  const shortest = Math.min(minLength, duration);
  const safeEnd = Math.min(Math.max(end, shortest), duration);
  const safeStart = Math.min(Math.max(start, 0), safeEnd - shortest);
  if (safeEnd - safeStart <= maxLength) return [safeStart, safeEnd];
  return moved === 0
    ? [safeStart, Math.min(duration, safeStart + maxLength)]
    : [Math.max(0, safeEnd - maxLength), safeEnd];
}

export function nearestEdge([start, end]: Span, time: number): Edge {
  if (time <= start) return 0;
  if (time >= end) return 1;
  return time - start <= end - time ? 0 : 1;
}

export function moveEdge(
  [start, end]: Span,
  edge: Edge,
  time: number,
  duration: number,
  minLength = step,
  maxLength?: number,
): Span {
  const shortest = Math.min(minLength, duration);
  if (edge === 0) {
    const nextStart = Math.min(Math.max(0, time), end - shortest);
    const nextEnd = maxLength !== undefined && end - nextStart > maxLength ? Math.min(duration, nextStart + maxLength) : end;
    return [Math.max(0, nextStart), nextEnd];
  }
  const nextEnd = Math.max(Math.min(duration, time), start + shortest);
  const nextStart = maxLength !== undefined && nextEnd - start > maxLength ? Math.max(0, nextEnd - maxLength) : start;
  return [nextStart, Math.min(duration, nextEnd)];
}

export function movedEdge(previous: Span, next: Span): Edge | null {
  const startMoved = next[0] !== previous[0];
  const endMoved = next[1] !== previous[1];
  if (startMoved && endMoved) return next[0] > previous[0] ? 1 : 0;
  if (startMoved) return 0;
  if (endMoved) return 1;
  return null;
}

export function edgeTime([start, end]: Span, edge: Edge) {
  return edge === 0 ? start : Math.max(start, end - 0.001);
}

export function tileCount(width: number, height: number, aspect: number) {
  if (width <= 0 || height <= 0) return 0;
  const tile = height * Math.min(2, Math.max(0.5, aspect));
  return Math.min(24, Math.max(4, Math.round(width / tile)));
}

export function tileTimes(duration: number, count: number) {
  return Array.from({ length: count }, (_, index) => ((index + 0.5) * duration) / count);
}

export function tileDecodeWidth(tile: Size, aspect: number, pixelRatio: number) {
  const needed = Math.max(tile.width, tile.height * aspect) * pixelRatio;
  return Math.min(480, Math.max(32, Math.ceil(needed / 16) * 16));
}

export function coverCrop(source: Size, target: Size) {
  const scale = Math.max(target.width / source.width, target.height / source.height);
  const width = target.width / scale;
  const height = target.height / scale;
  return { x: (source.width - width) / 2, y: (source.height - height) / 2, width, height };
}
