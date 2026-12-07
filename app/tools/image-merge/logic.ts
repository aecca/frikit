import { fitCanvas } from "~/lib/canvas-size";
import type { Size } from "~/lib/geometry";
import type { ImageFormat } from "~/lib/image";

export type MergeLayout = "horizontal" | "vertical" | "grid";
export type MergeBackground = "white" | "transparent" | "black";

export type Placement = { x: number; y: number; width: number; height: number };

export type LayoutResult = {
  width: number;
  height: number;
  placements: Placement[];
};

export type MergePlan = LayoutResult & { full: Size; reduced: boolean };

export type MergeOptions = {
  layout: MergeLayout;
  gap: number;
  padding: number;
  matchSide: boolean;
  columns: number;
};

export function autoColumns(count: number) {
  return Math.max(1, Math.ceil(Math.sqrt(count)));
}

export function computeMergeLayout(sizes: Size[], options: MergeOptions): LayoutResult {
  if (sizes.length === 0) return { width: 0, height: 0, placements: [] };

  const gap = Math.max(0, Math.round(options.gap));
  const pad = Math.max(0, Math.round(options.padding));
  const normalized = sizes.map((s) => ({ width: Math.max(1, s.width), height: Math.max(1, s.height) }));

  if (options.layout === "horizontal") {
    const targetH = Math.max(...normalized.map((s) => s.height));
    const scaled = normalized.map((s) =>
      options.matchSide ? { width: Math.max(1, Math.round((s.width * targetH) / s.height)), height: targetH } : s,
    );
    const innerW = scaled.reduce((sum, s) => sum + s.width, 0) + gap * (scaled.length - 1);
    const innerH = Math.max(...scaled.map((s) => s.height));
    let x = pad;
    const placements = scaled.map((s) => {
      const rect = { x, y: pad + Math.round((innerH - s.height) / 2), width: s.width, height: s.height };
      x += s.width + gap;
      return rect;
    });
    return { width: innerW + pad * 2, height: innerH + pad * 2, placements };
  }

  if (options.layout === "vertical") {
    const targetW = Math.max(...normalized.map((s) => s.width));
    const scaled = normalized.map((s) =>
      options.matchSide ? { width: targetW, height: Math.max(1, Math.round((s.height * targetW) / s.width)) } : s,
    );
    const innerW = Math.max(...scaled.map((s) => s.width));
    const innerH = scaled.reduce((sum, s) => sum + s.height, 0) + gap * (scaled.length - 1);
    let y = pad;
    const placements = scaled.map((s) => {
      const rect = { x: pad + Math.round((innerW - s.width) / 2), y, width: s.width, height: s.height };
      y += s.height + gap;
      return rect;
    });
    return { width: innerW + pad * 2, height: innerH + pad * 2, placements };
  }

  const cols = Math.min(normalized.length, Math.max(1, Math.round(options.columns)));
  const rows = Math.ceil(normalized.length / cols);
  const cellW = Math.max(...normalized.map((s) => s.width));
  const cellH = Math.max(...normalized.map((s) => s.height));
  const placements = normalized.map((s, index) => {
    const cellX = pad + (index % cols) * (cellW + gap);
    const cellY = pad + Math.floor(index / cols) * (cellH + gap);
    const scale = options.matchSide ? Math.min(cellW / s.width, cellH / s.height) : 1;
    const drawW = Math.max(1, Math.round(s.width * scale));
    const drawH = Math.max(1, Math.round(s.height * scale));
    return { x: cellX + Math.round((cellW - drawW) / 2), y: cellY + Math.round((cellH - drawH) / 2), width: drawW, height: drawH };
  });
  return {
    width: cols * cellW + gap * (cols - 1) + pad * 2,
    height: rows * cellH + gap * (rows - 1) + pad * 2,
    placements,
  };
}

export function scaleLayout(layout: LayoutResult, scale: number, width: number, height: number): LayoutResult {
  return {
    width,
    height,
    placements: layout.placements.map((p) => ({
      x: Math.round(p.x * scale),
      y: Math.round(p.y * scale),
      width: Math.max(1, Math.round(p.width * scale)),
      height: Math.max(1, Math.round(p.height * scale)),
    })),
  };
}

export function planMerge(sizes: Size[], options: MergeOptions): MergePlan {
  const layout = computeMergeLayout(sizes, options);
  const full = { width: layout.width, height: layout.height };
  if (layout.width === 0) return { ...layout, full, reduced: false };
  const fit = fitCanvas(layout.width, layout.height);
  if (!fit.reduced) return { ...layout, full, reduced: false };
  return { ...scaleLayout(layout, fit.scale, fit.width, fit.height), full, reduced: true };
}

export function hasTransparency(rgba: Uint8ClampedArray) {
  for (let index = 3; index < rgba.length; index += 4) {
    if (rgba[index] < 255) return true;
  }
  return false;
}

export function defaultFormat(transparent: boolean, background: MergeBackground): ImageFormat {
  return transparent || background === "transparent" ? "png" : "jpeg";
}

export function fillFor(background: MergeBackground, format: ImageFormat) {
  if (background === "black") return "#111111";
  if (background === "white" || format === "jpeg") return "#ffffff";
  return null;
}

export function drawMergedCanvas(
  ctx: CanvasRenderingContext2D,
  sources: CanvasImageSource[],
  layout: LayoutResult,
  fill: string | null,
) {
  ctx.clearRect(0, 0, layout.width, layout.height);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, layout.width, layout.height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  sources.forEach((source, index) => {
    const rect = layout.placements[index];
    if (rect) ctx.drawImage(source, rect.x, rect.y, rect.width, rect.height);
  });
}
