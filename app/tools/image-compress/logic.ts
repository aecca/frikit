import { encodeImage } from "~/lib/codecs/client";
import { cleanOriginal } from "~/lib/codecs/original";
import { type Encoding, encodings, sourceEncoding } from "~/lib/codecs/types";
import { baseName } from "~/lib/files";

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
