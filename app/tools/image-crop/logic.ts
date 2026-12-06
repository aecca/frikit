import { baseName } from "~/lib/files";
import { type Crop, drawCrop, shownSize } from "~/lib/crop";
import type { Box, Point, Size } from "~/lib/geometry";
import { decodeImage, encodeCanvas, formatOfType, type ImageFormat, imageFormats, UnsupportedFormatError } from "~/lib/image";
import { clamp } from "~/lib/math";
import type { Lang } from "~/lib/paths";

export const presets = ["free", "1:1", "4:5", "3:4", "16:9", "9:16"] as const;
export type Preset = (typeof presets)[number];

const suffixes: Record<Lang, string> = { es: "recortada", pt: "recortada", en: "cropped" };
const fallbackNames: Record<Lang, string> = { es: "imagen", pt: "imagem", en: "image" };

export function presetRatio(preset: Preset) {
  if (preset === "free") return undefined;
  const [width, height] = preset.split(":").map(Number);
  return width / height;
}

export function centerOf(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export function sizeAtRatio(width: number, bounds: Size, ratio: number): Size {
  let w = clamp(Math.round(width), 1, bounds.width);
  let h = Math.max(1, Math.round(w / ratio));
  while (h > bounds.height && w > 1) {
    w = Math.max(1, Math.min(w - 1, Math.round(bounds.height * ratio)));
    h = Math.max(1, Math.round(w / ratio));
  }
  return { width: w, height: Math.min(h, bounds.height) };
}

function place(size: Size, center: Point, bounds: Size): Box {
  return {
    x: clamp(Math.round(center.x - size.width / 2), 0, bounds.width - size.width),
    y: clamp(Math.round(center.y - size.height / 2), 0, bounds.height - size.height),
    width: size.width,
    height: size.height,
  };
}

export function presetCrop(bounds: Size, ratio: number, center: Point = { x: bounds.width / 2, y: bounds.height / 2 }) {
  return place(sizeAtRatio(bounds.width, bounds, ratio), center, bounds);
}

export function sourceCrop(crop: Crop, preview: Size, source: Size, ratio?: number): Crop {
  const from = shownSize(preview, crop.rotation);
  const to = shownSize(source, crop.rotation);
  const scaleX = to.width / from.width;
  const scaleY = to.height / from.height;
  const left = clamp(crop.x * scaleX, 0, to.width);
  const top = clamp(crop.y * scaleY, 0, to.height);
  const right = clamp((crop.x + crop.width) * scaleX, left, to.width);
  const bottom = clamp((crop.y + crop.height) * scaleY, top, to.height);
  if (ratio) {
    const size = sizeAtRatio((right - left + (bottom - top) * ratio) / 2, to, ratio);
    return { ...crop, ...place(size, { x: (left + right) / 2, y: (top + bottom) / 2 }, to) };
  }
  const x = Math.min(Math.round(left), to.width - 1);
  const y = Math.min(Math.round(top), to.height - 1);
  return {
    ...crop,
    x,
    y,
    width: clamp(Math.round(right) - x, 1, to.width - x),
    height: clamp(Math.round(bottom) - y, 1, to.height - y),
  };
}

export function cropFormat(type: string): ImageFormat {
  return formatOfType(type) ?? "png";
}

export function croppedName(filename: string, format: ImageFormat, lang: Lang) {
  const base = baseName(filename).trim() || fallbackNames[lang];
  return `${base}-${suffixes[lang]}.${imageFormats[format].extension}`;
}

async function encodeCrop(canvas: HTMLCanvasElement, format: ImageFormat): Promise<{ blob: Blob; format: ImageFormat }> {
  try {
    return { blob: await encodeCanvas(canvas, format, imageFormats[format].lossy ? 0.92 : undefined), format };
  } catch (error) {
    if (!(error instanceof UnsupportedFormatError) || format === "png") throw error;
    return { blob: await encodeCanvas(canvas, "png"), format: "png" };
  }
}

export async function cutImage(file: Blob, crop: Crop, preview: Size, ratio?: number) {
  const bitmap = await decodeImage(file);
  const canvas = document.createElement("canvas");
  try {
    const source = { width: bitmap.width, height: bitmap.height };
    const area = sourceCrop(crop, preview, source, ratio);
    canvas.width = area.width;
    canvas.height = area.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not available");
    drawCrop(context, bitmap, area);
    const encoded = await encodeCrop(canvas, cropFormat(file.type));
    return { ...encoded, width: area.width, height: area.height };
  } finally {
    bitmap.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}
