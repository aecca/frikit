import { extensionOf, withExtension } from "~/lib/files";
import { encodeCanvas, formatOfType, type ImageFormat, imageFormats, UnsupportedFormatError } from "~/lib/image";

export type Angle = 0 | 90 | 180 | 270;
export type Orientation = { angle: Angle; mirrored: boolean };
export type Step = "left" | "right" | "horizontal" | "vertical";
export type Size = { width: number; height: number };

export const upright: Orientation = { angle: 0, mirrored: false };

const angles: Angle[] = [0, 90, 180, 270];
const cosines: Record<Angle, number> = { 0: 1, 90: 0, 180: -1, 270: 0 };
const sines: Record<Angle, number> = { 0: 0, 90: 1, 180: 0, 270: -1 };

const quality = 0.95;

const formatsByExtension: Record<string, ImageFormat> = {
  jpg: "jpeg",
  jpeg: "jpeg",
  jpe: "jpeg",
  jfif: "jpeg",
  png: "png",
  webp: "webp",
};

function toAngle(degrees: number): Angle {
  return angles[(((degrees / 90) % 4) + 4) % 4];
}

export function turn(orientation: Orientation, step: Step): Orientation {
  const { angle, mirrored } = orientation;
  if (step === "right") return { angle: toAngle(angle + 90), mirrored };
  if (step === "left") return { angle: toAngle(angle - 90), mirrored };
  if (step === "horizontal") return { angle: toAngle(-angle), mirrored: !mirrored };
  return { angle: toAngle(180 - angle), mirrored: !mirrored };
}

export function isUpright(orientation: Orientation) {
  return orientation.angle === 0 && !orientation.mirrored;
}

export function orientationKey(orientation: Orientation) {
  return `${orientation.angle}${orientation.mirrored ? "m" : ""}`;
}

export function orientedSize(size: Size, orientation: Orientation): Size {
  return orientation.angle % 180 === 0 ? size : { width: size.height, height: size.width };
}

export function cssTransform(orientation: Orientation) {
  const parts: string[] = [];
  if (orientation.angle) parts.push(`rotate(${orientation.angle}deg)`);
  if (orientation.mirrored) parts.push("scaleX(-1)");
  return parts.join(" ");
}

export function canvasTransform(orientation: Orientation, width: number, height: number) {
  const flip = orientation.mirrored ? -1 : 1;
  const cos = cosines[orientation.angle];
  const sin = sines[orientation.angle];
  const a = cos * flip;
  const b = sin * flip;
  const c = -sin;
  const d = cos;
  const e = -(Math.min(0, a * width) + Math.min(0, c * height));
  const f = -(Math.min(0, b * width) + Math.min(0, d * height));
  return { a: a + 0, b: b + 0, c: c + 0, d: d + 0, e: e + 0, f: f + 0 };
}

export function outputFormat(type: string, name: string): ImageFormat {
  return formatOfType(type) ?? formatsByExtension[extensionOf(name)] ?? "jpeg";
}

export function outputName(name: string, format: ImageFormat) {
  return formatsByExtension[extensionOf(name)] === format ? name : withExtension(name, imageFormats[format].extension);
}

function flatten(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available");
  context.globalCompositeOperation = "destination-over";
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = "source-over";
}

async function encode(canvas: HTMLCanvasElement, format: ImageFormat): Promise<{ blob: Blob; format: ImageFormat }> {
  if (format === "jpeg") flatten(canvas);
  try {
    return { blob: await encodeCanvas(canvas, format, imageFormats[format].lossy ? quality : undefined), format };
  } catch (error) {
    if (!(error instanceof UnsupportedFormatError)) throw error;
    flatten(canvas);
    return { blob: await encodeCanvas(canvas, "jpeg", quality), format: "jpeg" };
  }
}

export async function rotateBitmap(bitmap: ImageBitmap, orientation: Orientation, format: ImageFormat) {
  const size = orientedSize({ width: bitmap.width, height: bitmap.height }, orientation);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  try {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not available");
    const { a, b, c, d, e, f } = canvasTransform(orientation, bitmap.width, bitmap.height);
    context.setTransform(a, b, c, d, e, f);
    context.drawImage(bitmap, 0, 0);
    context.setTransform(1, 0, 0, 1, 0, 0);
    return await encode(canvas, format);
  } finally {
    canvas.width = 0;
  }
}
