import { encodeImage } from "~/lib/codecs/client";
import { cleanOriginal } from "~/lib/codecs/original";
import { type Encoding, encodings, sourceEncoding } from "~/lib/codecs/types";
import { withExtension } from "~/lib/files";

export const targets: Encoding[] = ["jpeg", "png", "webp", "avif"];

type FileLike = { name: string; type: string };

export function isAlready(file: FileLike, target: Encoding) {
  return sourceEncoding(file) === target;
}

export function convertedName(name: string, target: Encoding) {
  return withExtension(name, encodings[target].extension);
}

export async function convertImage(file: File, target: Encoding, quality: number, signal?: AbortSignal) {
  const original = isAlready(file, target) ? await cleanOriginal(file, target) : undefined;
  if (original) return { blob: original, name: file.name, kept: true, flattened: false };
  const { blob, flattened } = await encodeImage(file, { format: target, quality }, { signal });
  return { blob, name: convertedName(file.name, target), kept: false, flattened };
}
