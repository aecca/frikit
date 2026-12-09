import { extensionOf } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { imageFormats } from "~/lib/image";

export type Encoding = "jpeg" | "png" | "webp" | "avif";

export const encodings: Record<Encoding, { mime: string; extension: string; label: string; lossy: boolean }> = {
  ...imageFormats,
  avif: { mime: "image/avif", extension: "avif", label: "AVIF", lossy: true },
};

const extensions: Record<string, Encoding> = {
  jpg: "jpeg",
  jpeg: "jpeg",
  jpe: "jpeg",
  jfif: "jpeg",
  png: "png",
  webp: "webp",
  avif: "avif",
};

type FileLike = { name: string; type: string };

export function encodingOfType(type: string): Encoding | undefined {
  return (Object.keys(encodings) as Encoding[]).find((encoding) => encodings[encoding].mime === type);
}

export function sourceEncoding({ name, type }: FileLike): Encoding | undefined {
  return type ? encodingOfType(type) : extensions[extensionOf(name)];
}

const labels: Record<string, string> = {
  jpeg: "JPG",
  jpg: "JPG",
  jpe: "JPG",
  jfif: "JPG",
  png: "PNG",
  webp: "WebP",
  gif: "GIF",
  bmp: "BMP",
  avif: "AVIF",
  heic: "HEIC",
  heif: "HEIF",
  tif: "TIFF",
  tiff: "TIFF",
  svg: "SVG",
  ico: "ICO",
  icon: "ICO",
};

export function formatLabel({ name, type }: FileLike) {
  const subtype = type.startsWith("image/") ? type.slice(6).replace(/^x-/, "").replace(/\+xml$/, "") : "";
  const key = subtype || extensionOf(name);
  return labels[key] ?? key.toUpperCase();
}

export function isHeif({ name, type }: FileLike) {
  return type === "image/heic" || type === "image/heif" || ["heic", "heif"].includes(extensionOf(name));
}

export type CodecProblem = "unreadable" | "failed" | "offline";

export type Encoded = { blob: Blob; width: number; height: number; source: Size; flattened: boolean };

export type Settings = { format: Encoding; quality: number; reduceColors: boolean; sized: boolean };

export type CodecRequest =
  | { type: "encode"; id: number; file: Blob; settings: Settings }
  | { type: "size"; id: number; size: Size };

export type CodecReply =
  | { type: "source"; id: number; size: Size }
  | { type: "done"; id: number; result: Encoded }
  | { type: "error"; id: number; problem: CodecProblem };
