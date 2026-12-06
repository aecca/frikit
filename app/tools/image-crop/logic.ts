import { type Crop, shownSize } from "~/lib/crop";
import { baseName } from "~/lib/files";
import type { Box, Point, Size } from "~/lib/geometry";
import { decodeImage, encodeCanvas, formatOfType, type ImageFormat, imageFormats, UnsupportedFormatError } from "~/lib/image";
import { clamp } from "~/lib/math";

export const presets = ["free", "original", "1:1", "4:5", "3:4", "2:3", "9:16"] as const;
export type Preset = (typeof presets)[number];
export type FixedPreset = Exclude<Preset, "free" | "original">;

export type SocialPresetId = "ig-post" | "ig-portrait" | "story" | "youtube" | "linkedin" | "whatsapp";
export type SocialPreset = {
  id: SocialPresetId;
  preset: FixedPreset;
  portrait: boolean;
  ratioLabel: string;
};

export const socialPresets: SocialPreset[] = [
  { id: "ig-post", preset: "1:1", portrait: true, ratioLabel: "1:1" },
  { id: "ig-portrait", preset: "4:5", portrait: true, ratioLabel: "4:5" },
  { id: "story", preset: "9:16", portrait: true, ratioLabel: "9:16" },
  { id: "youtube", preset: "9:16", portrait: false, ratioLabel: "16:9" },
  { id: "linkedin", preset: "2:3", portrait: false, ratioLabel: "3:2" },
  { id: "whatsapp", preset: "1:1", portrait: true, ratioLabel: "1:1" },
];

export function turns(preset: Preset) {
  return preset !== "free" && preset !== "original" && preset !== "1:1";
}

export function presetLabel(preset: FixedPreset, portrait: boolean) {
  if (portrait || preset === "1:1") return preset;
  const [width, height] = preset.split(":");
  return `${height}:${width}`;
}

export function presetRatio(preset: Preset, portrait: boolean, frame: Size) {
  if (preset === "free") return undefined;
  if (preset === "original") return frame.width / frame.height;
  const [width, height] = preset.split(":").map(Number);
  return portrait ? width / height : height / width;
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
    width: clamp(Math.round(right - left), 1, to.width - x),
    height: clamp(Math.round(bottom - top), 1, to.height - y),
  };
}

export function fittedSize(wanted: Partial<Size>, current: Size, frame: Size, ratio?: number): Size {
  if (ratio) {
    return wanted.width === undefined
      ? sizeAtRatio((wanted.height ?? current.height) * ratio, frame, ratio)
      : sizeAtRatio(wanted.width, frame, ratio);
  }
  return {
    width: clamp(Math.round(wanted.width ?? current.width), 1, frame.width),
    height: clamp(Math.round(wanted.height ?? current.height), 1, frame.height),
  };
}

export function cropOfSize(crop: Crop, size: Size, preview: Size, source: Size): Crop {
  const from = shownSize(source, crop.rotation);
  const to = shownSize(preview, crop.rotation);
  const width = Math.min(to.width, (size.width * to.width) / from.width);
  const height = Math.min(to.height, (size.height * to.height) / from.height);
  const center = centerOf(crop);
  return {
    ...crop,
    x: clamp(center.x - width / 2, 0, to.width - width),
    y: clamp(center.y - height / 2, 0, to.height - height),
    width,
    height,
  };
}

export function straightenScale(frame: Size, angle: number) {
  if (angle === 0) return 1;
  const radians = (Math.abs(angle) * Math.PI) / 180;
  const long = Math.max(frame.width / frame.height, frame.height / frame.width);
  return Math.cos(radians) + long * Math.sin(radians);
}

export function cropFormat(type: string): ImageFormat {
  return formatOfType(type) ?? "png";
}

export function croppedName(filename: string, format: ImageFormat, words: { fallbackName: string; suffix: string }) {
  const base = baseName(filename).trim() || words.fallbackName;
  return `${base}-${words.suffix}.${imageFormats[format].extension}`;
}

async function encodeCrop(canvas: HTMLCanvasElement, format: ImageFormat): Promise<{ blob: Blob; format: ImageFormat }> {
  try {
    return { blob: await encodeCanvas(canvas, format, imageFormats[format].lossy ? 0.92 : undefined), format };
  } catch (error) {
    if (!(error instanceof UnsupportedFormatError) || format === "png") throw error;
    return { blob: await encodeCanvas(canvas, "png"), format: "png" };
  }
}

function drawStraightened(context: CanvasRenderingContext2D, image: ImageBitmap, area: Crop, angle: number) {
  const source = { width: image.width, height: image.height };
  const frame = shownSize(source, area.rotation);
  const scale = straightenScale(frame, angle) * (angle === 0 ? 1 : 1.002);
  context.imageSmoothingQuality = "high";
  context.translate(frame.width / 2 - area.x, frame.height / 2 - area.y);
  context.rotate((angle * Math.PI) / 180);
  context.scale(area.flipX ? -scale : scale, area.flipY ? -scale : scale);
  context.rotate((area.rotation * Math.PI) / 180);
  context.drawImage(image, -source.width / 2, -source.height / 2);
}

export async function cutImage(file: Blob, crop: Crop, preview: Size, angle = 0, ratio?: number) {
  const bitmap = await decodeImage(file);
  const canvas = document.createElement("canvas");
  try {
    const source = { width: bitmap.width, height: bitmap.height };
    const area = sourceCrop(crop, preview, source, ratio);
    canvas.width = area.width;
    canvas.height = area.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not available");
    drawStraightened(context, bitmap, area, angle);
    const encoded = await encodeCrop(canvas, cropFormat(file.type));
    return { ...encoded, width: area.width, height: area.height };
  } finally {
    bitmap.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}
