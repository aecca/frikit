import { encodeImage } from "~/lib/codecs/client";
import { type Encoding, encodings, sourceEncoding } from "~/lib/codecs/types";
import { baseName } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { parseNumber } from "~/lib/numbers";

export type Target =
  | { mode: "percent"; percent: number }
  | { mode: "size"; width: number | null; height: number | null; keepRatio: boolean };

export type Side = "width" | "height";

export type Sizing = { width: string; height: string; side: Side; lock: boolean };

export const maxSide = 8000;

const quality = 92;

export function parsePixels(text: string, locale: string): { value: number | null; invalid: boolean } {
  const trimmed = text.trim();
  if (!trimmed) return { value: null, invalid: false };
  const grouped = /^\d{1,3}([.,\s]\d{3})+$/.test(trimmed);
  const number = grouped ? Number(trimmed.replace(/\D/g, "")) : parseNumber(trimmed, locale);
  const value = number === null ? 0 : Math.round(number);
  return value >= 1 ? { value, invalid: false } : { value: null, invalid: true };
}

export function targetKey(target: Target) {
  return target.mode === "percent"
    ? `percent:${target.percent}`
    : `size:${target.width ?? ""}x${target.height ?? ""}:${target.keepRatio && target.width !== null && target.height !== null}`;
}

function clampSide(value: number) {
  return Math.min(maxSide, Math.max(1, Math.round(value)));
}

export function resizedSize(source: Size, target: Target): { size: Size; capped: boolean } {
  if (target.mode === "size" && !target.keepRatio && target.width !== null && target.height !== null) {
    return {
      size: { width: clampSide(target.width), height: clampSide(target.height) },
      capped: target.width > maxSide || target.height > maxSide,
    };
  }
  let scale = 1;
  let capped = false;
  if (target.mode === "percent") {
    scale = target.percent / 100;
  } else if (target.width !== null || target.height !== null) {
    const wanted = Math.min(
      target.width === null ? Infinity : target.width / source.width,
      target.height === null ? Infinity : target.height / source.height,
    );
    scale = Math.min(wanted, maxSide / source.width, maxSide / source.height);
    capped = scale < wanted;
  }
  return {
    size: {
      width: Math.max(1, Math.round(source.width * scale)),
      height: Math.max(1, Math.round(source.height * scale)),
    },
    capped,
  };
}

export function shownSizing(sizing: Sizing, source: Size | undefined, locale: string): Record<Side, string> {
  if (!sizing.lock) return { width: sizing.width, height: sizing.height };
  const other: Side = sizing.side === "width" ? "height" : "width";
  const typed = parsePixels(sizing[sizing.side], locale).value;
  const follow = typed === null || !source ? "" : String(Math.max(1, Math.round((typed * source[other]) / source[sizing.side])));
  return sizing.side === "width" ? { width: sizing.width, height: follow } : { width: follow, height: sizing.height };
}

export function sizingTarget(sizing: Sizing, locale: string): Target | null {
  const width = parsePixels(sizing.width, locale).value;
  const height = parsePixels(sizing.height, locale).value;
  if (!sizing.lock) return width === null && height === null ? null : { mode: "size", width, height, keepRatio: false };
  if (sizing.side === "width") return width === null ? null : { mode: "size", width, height: null, keepRatio: true };
  return height === null ? null : { mode: "size", width: null, height, keepRatio: true };
}

export function enlarges(source: Size, size: Size) {
  return size.width > source.width || size.height > source.height;
}

export function outputFormat(file: { name: string; type: string }): Encoding {
  return sourceEncoding(file) ?? "jpeg";
}

export function outputName(name: string, format: Encoding, size: Size) {
  const base = baseName(name);
  const same = sourceEncoding({ name, type: "" }) === format;
  return `${base}-${size.width}x${size.height}.${same ? name.slice(base.length + 1) : encodings[format].extension}`;
}

export async function resizeImage(file: File, target: Target, signal?: AbortSignal) {
  const format = outputFormat(file);
  const size = (source: Size) => resizedSize(source, target).size;
  const encoded = await encodeImage(file, { format, quality, size }, { signal });
  const to = { width: encoded.width, height: encoded.height };
  const { capped } = resizedSize(encoded.source, target);
  return { blob: encoded.blob, name: outputName(file.name, format, to), from: encoded.source, to, capped };
}
