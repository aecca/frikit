import type { Format } from "~/lib/background/engine";
import { baseName } from "~/lib/files";

export type Background = "transparent" | "white" | "color";

export function exportFormat(background: Background, chosen: Format): Format {
  return background === "transparent" ? "png" : chosen;
}

export function outputName(name: string, format: Format, suffix: string) {
  return `${baseName(name)}-${suffix}.${format === "jpeg" ? "jpg" : "png"}`;
}

export type Brush = "erase" | "restore";
export type Spot = { x: number; y: number };
export type Stroke = { brush: Brush; size: number; spots: Spot[] };

export const brushSizes = { min: 4, max: 200, start: 40 };

export function brushSpacing(size: number) {
  return Math.max(1, size * 0.15);
}

export function stampsBetween(from: Spot, to: Spot, spacing: number): Spot[] {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / spacing));
  return Array.from({ length: steps }, (_, index) => {
    const progress = (index + 1) / steps;
    return { x: from.x + (to.x - from.x) * progress, y: from.y + (to.y - from.y) * progress };
  });
}

export function strokeStamps(stroke: Stroke): Spot[] {
  const [first, ...rest] = stroke.spots;
  if (!first) return [];
  const spacing = brushSpacing(stroke.size);
  const stamps = [first];
  let last = first;
  for (const spot of rest) {
    stamps.push(...stampsBetween(last, spot, spacing));
    last = spot;
  }
  return stamps;
}

export function resizeBrush(size: number, step: number) {
  return Math.min(brushSizes.max, Math.max(brushSizes.min, Math.round(size * (step > 0 ? 1.25 : 0.8))));
}
