import { baseName } from "~/lib/files";

export type RedactMode = "blur" | "pixelate" | "solid";
export type ExportFormat = "jpeg" | "png" | "webp";

export type RedactRegion = {
  id: string;
  mode: RedactMode;
  x: number;
  y: number;
  width: number;
  height: number;
  strength: number;
  color?: string;
};

export function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

export function normalizeBox(startX: number, startY: number, endX: number, endY: number) {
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
) {
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  const shortSide = Math.max(1, Math.min(width, height));

  for (const region of regions) {
    const rx = Math.max(0, Math.floor(region.x * width));
    const ry = Math.max(0, Math.floor(region.y * height));
    const rw = Math.min(width - rx, Math.ceil(region.width * width));
    const rh = Math.min(height - ry, Math.ceil(region.height * height));
    if (rw < 2 || rh < 2) continue;

    if (region.mode === "solid") {
      ctx.fillStyle = region.color ?? "#111111";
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

    // Blur: combine downscale-upscale smooth pass with CSS canvas filter when supported so Safari, Firefox & Chrome all produce strong, clean blur without edge halos.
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

export function redactedFileName(originalName: string, format: ExportFormat, suffix: string) {
  const ext = format === "jpeg" ? "jpg" : format;
  return `${baseName(originalName)}-${suffix}.${ext}`;
}

export function mimeForFormat(format: ExportFormat) {
  return format === "jpeg" ? "image/jpeg" : format === "png" ? "image/png" : "image/webp";
}
