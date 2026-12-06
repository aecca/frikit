import type { Size } from "~/lib/geometry";

export type MergeLayout = "horizontal" | "vertical" | "grid";
export type MergeBackground = "white" | "transparent" | "black";
export type MergeFormat = "jpeg" | "png" | "webp";

export type Placement = { x: number; y: number; width: number; height: number };

export type LayoutResult = {
  width: number;
  height: number;
  placements: Placement[];
};

export const maxOutputSide = 4096;

export function computeMergeLayout(
  sizes: Size[],
  layout: MergeLayout,
  gap: number,
  padding: number,
  matchSide: boolean,
): LayoutResult {
  if (sizes.length === 0) return { width: 0, height: 0, placements: [] };

  const safeGap = Math.max(0, Math.round(gap));
  const safePad = Math.max(0, Math.round(padding));
  const normalized = sizes.map((s) => ({ width: Math.max(1, s.width), height: Math.max(1, s.height) }));

  let width = 0;
  let height = 0;
  let placements: Placement[] = [];

  if (layout === "horizontal") {
    const targetH = matchSide
      ? Math.max(...normalized.map((s) => s.height))
      : Math.max(...normalized.map((s) => s.height));
    const scaled = normalized.map((s) => {
      if (!matchSide) return s;
      const w = Math.max(1, Math.round((s.width * targetH) / s.height));
      return { width: w, height: targetH };
    });
    const innerW = scaled.reduce((sum, s) => sum + s.width, 0) + safeGap * Math.max(0, scaled.length - 1);
    const innerH = Math.max(...scaled.map((s) => s.height));
    width = innerW + safePad * 2;
    height = innerH + safePad * 2;
    let x = safePad;
    placements = scaled.map((s) => {
      const y = safePad + Math.round((innerH - s.height) / 2);
      const rect = { x, y, width: s.width, height: s.height };
      x += s.width + safeGap;
      return rect;
    });
  } else if (layout === "vertical") {
    const targetW = Math.max(...normalized.map((s) => s.width));
    const scaled = normalized.map((s) => {
      if (!matchSide) return s;
      const h = Math.max(1, Math.round((s.height * targetW) / s.width));
      return { width: targetW, height: h };
    });
    const innerW = Math.max(...scaled.map((s) => s.width));
    const innerH = scaled.reduce((sum, s) => sum + s.height, 0) + safeGap * Math.max(0, scaled.length - 1);
    width = innerW + safePad * 2;
    height = innerH + safePad * 2;
    let y = safePad;
    placements = scaled.map((s) => {
      const x = safePad + Math.round((innerW - s.width) / 2);
      const rect = { x, y, width: s.width, height: s.height };
      y += s.height + safeGap;
      return rect;
    });
  } else {
    const cols = normalized.length === 1 ? 1 : 2;
    const rows = Math.ceil(normalized.length / cols);
    const cellW = Math.max(...normalized.map((s) => s.width));
    const cellH = Math.max(...normalized.map((s) => s.height));
    width = cols * cellW + safeGap * Math.max(0, cols - 1) + safePad * 2;
    height = rows * cellH + safeGap * Math.max(0, rows - 1) + safePad * 2;
    placements = normalized.map((s, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const cellX = safePad + col * (cellW + safeGap);
      const cellY = safePad + row * (cellH + safeGap);
      const scale = matchSide ? Math.min(cellW / s.width, cellH / s.height) : 1;
      const drawW = Math.max(1, Math.round(s.width * scale));
      const drawH = Math.max(1, Math.round(s.height * scale));
      return {
        x: cellX + Math.round((cellW - drawW) / 2),
        y: cellY + Math.round((cellH - drawH) / 2),
        width: drawW,
        height: drawH,
      };
    });
  }

  const longest = Math.max(width, height);
  if (longest > maxOutputSide) {
    const ratio = maxOutputSide / longest;
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
    placements = placements.map((p) => ({
      x: Math.round(p.x * ratio),
      y: Math.round(p.y * ratio),
      width: Math.max(1, Math.round(p.width * ratio)),
      height: Math.max(1, Math.round(p.height * ratio)),
    }));
  }

  return { width, height, placements };
}

export function drawMergedCanvas(
  ctx: CanvasRenderingContext2D,
  sources: { image: CanvasImageSource; width: number; height: number }[],
  layout: LayoutResult,
  background: MergeBackground,
  format: MergeFormat,
) {
  ctx.clearRect(0, 0, layout.width, layout.height);
  const opaqueBg = format === "jpeg" && background === "transparent" ? "white" : background;
  if (opaqueBg !== "transparent") {
    ctx.fillStyle = opaqueBg === "black" ? "#111111" : "#ffffff";
    ctx.fillRect(0, 0, layout.width, layout.height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  sources.forEach((source, index) => {
    const rect = layout.placements[index];
    if (!rect) return;
    ctx.drawImage(source.image, rect.x, rect.y, rect.width, rect.height);
  });
}

export function mergeMime(format: MergeFormat) {
  return format === "jpeg" ? "image/jpeg" : format === "png" ? "image/png" : "image/webp";
}

export function mergeExtension(format: MergeFormat) {
  return format === "jpeg" ? "jpg" : format;
}
