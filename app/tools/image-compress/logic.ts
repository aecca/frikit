import { encodeImage } from "~/lib/codecs/client";
import { cleanOriginal } from "~/lib/codecs/original";
import { type Encoding, encodings, sourceEncoding } from "~/lib/codecs/types";
import { baseName } from "~/lib/files";
import type { Size } from "~/lib/geometry";

export type Output = "original" | "jpeg" | "webp";

export function outputFormat(output: Output, file: { name: string; type: string }): Encoding {
  if (output !== "original") return output;
  return sourceEncoding(file) ?? "jpeg";
}

export function compressedName(name: string, format: Encoding, suffix: string) {
  const base = baseName(name);
  const extension = sourceEncoding({ name, type: "" }) === format ? name.slice(base.length + 1) : encodings[format].extension;
  return `${base}-${suffix}.${extension}`;
}

export function savedPercent(before: number, after: number) {
  return before > 0 ? Math.round((1 - after / before) * 100) : 0;
}

export async function compressImage(file: File, output: Output, quality: number, signal?: AbortSignal) {
  const format = outputFormat(output, file);
  const encoded = await encodeImage(file, { format, quality, reduceColors: true }, { signal });
  const original = sourceEncoding(file) === format ? await cleanOriginal(file, format) : undefined;
  const kept = original !== undefined && original.size <= encoded.blob.size;
  return { blob: kept ? original : encoded.blob, format, kept };
}

export type Fitted = { blob: Blob; format: Encoding; kept: boolean; scaled: boolean; fits: boolean };

function scaled(factor: number) {
  return (source: Size) => ({
    width: Math.max(1, Math.round(source.width * factor)),
    height: Math.max(1, Math.round(source.height * factor)),
  });
}

export async function compressToSize(file: File, output: Output, bytes: number, signal?: AbortSignal): Promise<Fitted> {
  const format = outputFormat(output, file);
  if (sourceEncoding(file) === format) {
    const original = await cleanOriginal(file, format);
    if (original && original.size <= bytes) return { blob: original, format, kept: true, scaled: false, fits: true };
  }
  let low = 10;
  let high = 95;
  let fitted: Blob | undefined;
  let smallest: Blob | undefined;
  while (low <= high) {
    const quality = Math.round((low + high) / 2);
    const { blob } = await encodeImage(file, { format, quality, reduceColors: true }, { signal });
    if (!smallest || blob.size < smallest.size) smallest = blob;
    if (blob.size <= bytes) {
      fitted = blob;
      low = quality + 5;
    } else {
      high = quality - 5;
    }
  }
  if (fitted) return { blob: fitted, format, kept: false, scaled: false, fits: true };
  let factor = 1;
  let last = smallest;
  for (let attempt = 0; attempt < 4 && last; attempt += 1) {
    factor *= Math.min(0.9, Math.sqrt(bytes / last.size) * 0.95);
    const { blob } = await encodeImage(file, { format, quality: 60, reduceColors: true, size: scaled(factor) }, { signal });
    last = blob;
    if (blob.size <= bytes) return { blob, format, kept: false, scaled: true, fits: true };
  }
  const blob = last ?? file;
  return { blob, format, kept: false, scaled: true, fits: blob.size <= bytes };
}
