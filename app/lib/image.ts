import type { Size } from "./geometry";
import { VendorDownloadError } from "./vendor";

export type ImageFormat = "jpeg" | "png" | "webp";

export const imageFormats: Record<ImageFormat, { mime: string; extension: string; label: string; lossy: boolean }> = {
  jpeg: { mime: "image/jpeg", extension: "jpg", label: "JPG", lossy: true },
  png: { mime: "image/png", extension: "png", label: "PNG", lossy: false },
  webp: { mime: "image/webp", extension: "webp", label: "WebP", lossy: true },
};

export function formatOfType(type: string): ImageFormat | undefined {
  return (Object.keys(imageFormats) as ImageFormat[]).find((format) => imageFormats[format].mime === type);
}

export function fitWithin(width: number, height: number, maxWidth: number, maxHeight: number) {
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

const hevcBrands = new Set(["heic", "heix", "heim", "heis", "hevc", "hevx", "hevm", "hevs"]);

function brandAt(bytes: Uint8Array, at: number) {
  return String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
}

export function isHeifHeader(bytes: Uint8Array) {
  if (bytes.length < 16 || brandAt(bytes, 4) !== "ftyp") return false;
  const end = Math.min(bytes.length, ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0);
  const brands = [brandAt(bytes, 8)];
  for (let at = 16; at + 4 <= end; at += 4) brands.push(brandAt(bytes, at));
  if (brands.some((brand) => hevcBrands.has(brand))) return true;
  return brands.some((brand) => brand === "mif1" || brand === "msf1") && !brands.some((brand) => brand.startsWith("avi"));
}

export async function decodeImage(file: Blob) {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (error) {
    if (!isHeifHeader(new Uint8Array(await file.slice(0, 64).arrayBuffer()))) throw error;
    const { heicTo } = await import("heic-to/csp").catch((cause: unknown) => {
      throw new VendorDownloadError("heic-to", cause);
    });
    return heicTo({ blob: file, type: "bitmap" });
  }
}

export function paint(source: CanvasImageSource, width: number, height: number, background?: string) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available");
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
  }
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, width, height);
  return canvas;
}

export class UnsupportedFormatError extends Error {}

export async function encodeCanvas(canvas: HTMLCanvasElement, format: ImageFormat, quality?: number) {
  const { mime } = imageFormats[format];
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));
  if (!blob) throw new Error("The image could not be encoded");
  if (blob.type !== mime) throw new UnsupportedFormatError(mime);
  return blob;
}

export function scaleSteps(from: Size, to: Size): Size[] {
  const steps: Size[] = [];
  let { width, height } = from;
  while (width / 2 > to.width || height / 2 > to.height) {
    if (width / 2 > to.width) width = Math.round(width / 2);
    if (height / 2 > to.height) height = Math.round(height / 2);
    steps.push({ width, height });
  }
  steps.push({ width: to.width, height: to.height });
  return steps;
}
