import { baseName } from "~/lib/files";
import type { Box } from "~/lib/geometry";

export type RedactMode = "blur" | "pixelate" | "solid";
export type Look = { mode: RedactMode; strength: number; color: string };
export type RedactRegion = Box & Look & { id: string };
export type Corner = "nw" | "ne" | "sw" | "se";
export type Step = (regions: RedactRegion[]) => RedactRegion[];
export type HistoryState = { past: RedactRegion[][]; regions: RedactRegion[]; future: RedactRegion[][] };
export type HistoryAction = { type: "commit" | "patch"; step: Step } | { type: "undo" } | { type: "redo" } | { type: "reset" };

export const minSide = 0.01;
const depth = 40;

export const emptyHistory: HistoryState = { past: [], regions: [], future: [] };

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function clamp01(value: number) {
  return clamp(value, 0, 1);
}

export function normalizeBox(startX: number, startY: number, endX: number, endY: number): Box {
  const x1 = clamp01(startX);
  const y1 = clamp01(startY);
  const x2 = clamp01(endX);
  const y2 = clamp01(endY);
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

export function moveBox(box: Box, dx: number, dy: number): Box {
  return {
    x: clamp(box.x + dx, 0, 1 - box.width),
    y: clamp(box.y + dy, 0, 1 - box.height),
    width: box.width,
    height: box.height,
  };
}

export function resizeBox(box: Box, corner: Corner, dx: number, dy: number): Box {
  let left = box.x;
  let top = box.y;
  let right = box.x + box.width;
  let bottom = box.y + box.height;
  if (corner === "nw" || corner === "sw") left = clamp(left + dx, 0, right - minSide);
  else right = clamp(right + dx, left + minSide, 1);
  if (corner === "nw" || corner === "ne") top = clamp(top + dy, 0, bottom - minSide);
  else bottom = clamp(bottom + dy, top + minSide, 1);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function placeRegion(id: string, box: Box): Step {
  return (regions) => regions.map((region) => (region.id === id ? { ...region, ...box } : region));
}

export function restyleRegion(id: string, look: Partial<Look>): Step {
  return (regions) => regions.map((region) => (region.id === id ? { ...region, ...look } : region));
}

export function removeRegion(id: string): Step {
  return (regions) => regions.filter((region) => region.id !== id);
}

export function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  if (action.type === "reset") return emptyHistory;
  if (action.type === "undo") {
    const last = state.past.at(-1);
    if (!last) return state;
    return { past: state.past.slice(0, -1), regions: last, future: [state.regions, ...state.future].slice(0, depth) };
  }
  if (action.type === "redo") {
    const [next, ...rest] = state.future;
    if (!next) return state;
    return { past: [...state.past, state.regions].slice(-depth), regions: next, future: rest };
  }
  const regions = action.step(state.regions);
  if (regions === state.regions) return state;
  if (action.type === "patch") return { ...state, regions };
  return { past: [...state.past, state.regions].slice(-depth), regions, future: [] };
}

export function pixelateImageData(data: Uint8ClampedArray, width: number, height: number, blockSize: number) {
  const step = Math.max(2, Math.round(blockSize));
  for (let by = 0; by < height; by += step) {
    const bh = Math.min(step, height - by);
    for (let bx = 0; bx < width; bx += step) {
      const bw = Math.min(step, width - bx);
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      const count = bw * bh;
      for (let y = by; y < by + bh; y += 1) {
        for (let x = bx; x < bx + bw; x += 1) {
          const offset = (y * width + x) * 4;
          r += data[offset];
          g += data[offset + 1];
          b += data[offset + 2];
          a += data[offset + 3];
        }
      }
      const avgR = Math.round(r / count);
      const avgG = Math.round(g / count);
      const avgB = Math.round(b / count);
      const avgA = Math.round(a / count);
      for (let y = by; y < by + bh; y += 1) {
        for (let x = bx; x < bx + bw; x += 1) {
          const offset = (y * width + x) * 4;
          data[offset] = avgR;
          data[offset + 1] = avgG;
          data[offset + 2] = avgB;
          data[offset + 3] = avgA;
        }
      }
    }
  }
}

export function applyRedactionsToCanvas(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number,
  regions: RedactRegion[],
  background?: string,
) {
  ctx.clearRect(0, 0, width, height);
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(source, 0, 0, width, height);
  const shortSide = Math.max(1, Math.min(width, height));

  for (const region of regions) {
    const rx = Math.max(0, Math.floor(region.x * width));
    const ry = Math.max(0, Math.floor(region.y * height));
    const rw = Math.min(width - rx, Math.ceil(region.width * width));
    const rh = Math.min(height - ry, Math.ceil(region.height * height));
    if (rw < 2 || rh < 2) continue;

    if (region.mode === "solid") {
      ctx.fillStyle = region.color;
      ctx.fillRect(rx, ry, rw, rh);
      continue;
    }

    if (region.mode === "pixelate") {
      const blockSize = Math.max(4, Math.round((region.strength / 100) * shortSide * 0.08 + 4));
      const imgData = ctx.getImageData(rx, ry, rw, rh);
      pixelateImageData(imgData.data, rw, rh, blockSize);
      ctx.putImageData(imgData, rx, ry);
      continue;
    }

    const radius = Math.max(3, Math.round((region.strength / 100) * shortSide * 0.045 + 3));
    const factor = Math.max(3, Math.round(radius * 0.75));
    const smallW = Math.max(2, Math.round(rw / factor));
    const smallH = Math.max(2, Math.round(rh / factor));
    const scratch = document.createElement("canvas");
    scratch.width = smallW;
    scratch.height = smallH;
    const sctx = scratch.getContext("2d");
    if (sctx) {
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = "high";
      sctx.drawImage(ctx.canvas, rx, ry, rw, rh, 0, 0, smallW, smallH);
      ctx.save();
      ctx.beginPath();
      ctx.rect(rx, ry, rw, rh);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      if (typeof ctx.filter === "string") {
        ctx.filter = `blur(${Math.max(2, Math.round(radius * 0.6))}px)`;
      }
      ctx.drawImage(scratch, 0, 0, smallW, smallH, rx - radius, ry - radius, rw + radius * 2, rh + radius * 2);
      ctx.restore();
      scratch.width = 0;
      scratch.height = 0;
    }
  }
}

export function redactedFileName(originalName: string, extension: string, suffix: string) {
  return `${baseName(originalName)}-${suffix}.${extension}`;
}
