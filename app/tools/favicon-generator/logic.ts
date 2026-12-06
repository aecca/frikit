import { extensionOf } from "~/lib/files";
import type { Size } from "~/lib/geometry";

export const icoSizes = [16, 32, 48] as const;
export const appSizes = [192, 512] as const;
export const appleSize = 180;
export const smallest = 512;

export type Placement = { x: number; y: number; width: number; height: number };

export function placement(source: Size, size: number, padding: number): Placement {
  const box = Math.max(1, size - 2 * Math.round(size * padding));
  const scale = Math.min(box / source.width, box / source.height);
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  return { x: Math.floor((size - width) / 2), y: Math.floor((size - height) / 2), width, height };
}

export function fitLongest(source: Size, longest: number): Size {
  const scale = longest / Math.max(source.width, source.height);
  return { width: Math.max(1, Math.round(source.width * scale)), height: Math.max(1, Math.round(source.height * scale)) };
}

export function encodeIco(images: { size: number; png: Uint8Array }[]) {
  const header = 6;
  const entry = 16;
  let offset = header + entry * images.length;
  const bytes = new Uint8Array(images.reduce((total, image) => total + image.png.length, offset));
  const view = new DataView(bytes.buffer);
  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, images.length, true);
  images.forEach(({ size, png }, index) => {
    const at = header + index * entry;
    view.setUint8(at, size >= 256 ? 0 : size);
    view.setUint8(at + 1, size >= 256 ? 0 : size);
    view.setUint16(at + 4, 1, true);
    view.setUint16(at + 6, 32, true);
    view.setUint32(at + 8, png.length, true);
    view.setUint32(at + 12, offset, true);
    bytes.set(png, offset);
    offset += png.length;
  });
  return bytes;
}

export function isSvg(file: { name: string; type: string }) {
  return file.type === "image/svg+xml" || extensionOf(file.name) === "svg";
}

function length(value: string | undefined) {
  const match = value ? /^\s*(\d+(?:\.\d+)?|\.\d+)\s*(px)?\s*$/i.exec(value) : null;
  const number = match ? Number(match[1]) : Number.NaN;
  return number > 0 ? number : undefined;
}

function attribute(tag: string, name: string) {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag);
  return match ? (match[1] ?? match[2]) : undefined;
}

export function svgSize(text: string): Size | undefined {
  const tag = /<svg\b[^>]*>/i.exec(text)?.[0];
  if (!tag) return undefined;
  const width = length(attribute(tag, "width"));
  const height = length(attribute(tag, "height"));
  const box = attribute(tag, "viewBox")?.trim().split(/[\s,]+/).map(Number);
  const view = box?.length === 4 && box[2] > 0 && box[3] > 0 ? { width: box[2], height: box[3] } : undefined;
  if (width && height) return { width, height };
  if (view && width) return { width, height: (width * view.height) / view.width };
  if (view && height) return { width: (height * view.width) / view.height, height };
  return view;
}

export function isSquare(size: Size) {
  return Math.abs(size.width - size.height) <= Math.max(size.width, size.height) * 0.01;
}

export const manifest = `${JSON.stringify(
  {
    icons: [
      { src: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { src: "/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
  },
  null,
  2,
)}\n`;

export function linkTags(svg: boolean) {
  return [
    '<link rel="icon" href="/favicon.ico" sizes="32x32">',
    ...(svg ? ['<link rel="icon" href="/icon.svg" type="image/svg+xml">'] : []),
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/manifest.webmanifest">',
  ].join("\n");
}
