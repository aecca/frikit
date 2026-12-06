import { readText } from "~/lib/text";

export type Content = { mime: string; extension: string; text: string | null };

type Signature = { bytes: (number | null)[]; mime: string; extension: string };

const textType = /^(text\/|application\/(json|xml|javascript|ecmascript|x-www-form-urlencoded)|image\/svg\+xml)|\+(json|xml)$/;

const signatures: Signature[] = [
  { bytes: [0x89, 0x50, 0x4e, 0x47], mime: "image/png", extension: "png" },
  { bytes: [0xff, 0xd8, 0xff], mime: "image/jpeg", extension: "jpg" },
  { bytes: [0x47, 0x49, 0x46, 0x38], mime: "image/gif", extension: "gif" },
  { bytes: [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50], mime: "image/webp", extension: "webp" },
  { bytes: [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x41, 0x56, 0x45], mime: "audio/wav", extension: "wav" },
  { bytes: [0x00, 0x00, 0x01, 0x00], mime: "image/x-icon", extension: "ico" },
  { bytes: [0x25, 0x50, 0x44, 0x46, 0x2d], mime: "application/pdf", extension: "pdf" },
  { bytes: [0x50, 0x4b, 0x03, 0x04], mime: "application/zip", extension: "zip" },
  { bytes: [0x1f, 0x8b], mime: "application/gzip", extension: "gz" },
  { bytes: [0x49, 0x44, 0x33], mime: "audio/mpeg", extension: "mp3" },
  { bytes: [0x4f, 0x67, 0x67, 0x53], mime: "audio/ogg", extension: "ogg" },
  { bytes: [0x66, 0x4c, 0x61, 0x43], mime: "audio/flac", extension: "flac" },
  { bytes: [0x1a, 0x45, 0xdf, 0xa3], mime: "video/webm", extension: "webm" },
  { bytes: [0x77, 0x4f, 0x46, 0x32], mime: "font/woff2", extension: "woff2" },
  { bytes: [0x77, 0x4f, 0x46, 0x46], mime: "font/woff", extension: "woff" },
  { bytes: [0x4f, 0x54, 0x54, 0x4f], mime: "font/otf", extension: "otf" },
  { bytes: [0x00, 0x01, 0x00, 0x00, 0x00], mime: "font/ttf", extension: "ttf" },
];

const brands: Record<string, { mime: string; extension: string }> = {
  avif: { mime: "image/avif", extension: "avif" },
  avis: { mime: "image/avif", extension: "avif" },
  heic: { mime: "image/heic", extension: "heic" },
  heix: { mime: "image/heic", extension: "heic" },
  mif1: { mime: "image/heic", extension: "heic" },
  "M4A ": { mime: "audio/mp4", extension: "m4a" },
  "qt  ": { mime: "video/quicktime", extension: "mov" },
};

const extensions: Record<string, string> = {
  "image/svg+xml": "svg",
  "image/bmp": "bmp",
  "image/vnd.microsoft.icon": "ico",
  "application/json": "json",
  "application/xml": "xml",
  "text/xml": "xml",
  "text/plain": "txt",
  "text/csv": "csv",
  "text/html": "html",
  "text/css": "css",
  "text/javascript": "js",
  "application/javascript": "js",
  "video/mp4": "mp4",
  ...Object.fromEntries(signatures.map((signature) => [signature.mime, signature.extension])),
  ...Object.fromEntries(Object.values(brands).map((brand) => [brand.mime, brand.extension])),
};

function matches(bytes: Uint8Array, signature: Signature) {
  return signature.bytes.every((byte, index) => byte === null || bytes[index] === byte);
}

function ascii(bytes: Uint8Array, from: number, to: number) {
  return String.fromCharCode(...bytes.subarray(from, to));
}

export function sniff(bytes: Uint8Array): { mime: string; extension: string } | null {
  const found = signatures.find((signature) => matches(bytes, signature));
  if (found) return { mime: found.mime, extension: found.extension };
  if (bytes.length > 12 && ascii(bytes, 4, 8) === "ftyp") return brands[ascii(bytes, 8, 12)] ?? { mime: "video/mp4", extension: "mp4" };
  if (bytes[0] === 0xff && (bytes[1] & 0xe6) === 0xe2) return { mime: "audio/mpeg", extension: "mp3" };
  if (bytes.length > 14 && ascii(bytes, 0, 2) === "BM" && new DataView(bytes.buffer, bytes.byteOffset).getUint32(2, true) === bytes.length) {
    return { mime: "image/bmp", extension: "bmp" };
  }
  return null;
}

export function describeContent(bytes: Uint8Array, declared?: string): Content {
  const sniffed = sniff(bytes);
  if (sniffed) return { ...sniffed, text: null };
  const text = readText(bytes);
  if (declared) {
    return {
      mime: declared,
      extension: extensions[declared] ?? (text === null ? "bin" : "txt"),
      text: textType.test(declared) ? text : null,
    };
  }
  if (text === null) return { mime: "application/octet-stream", extension: "bin", text: null };
  if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(text)) return { mime: "image/svg+xml", extension: "svg", text };
  return { mime: "text/plain", extension: "txt", text };
}
