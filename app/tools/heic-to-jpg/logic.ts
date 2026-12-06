import { encodeImage } from "~/lib/codecs/client";
import { cleanOriginal } from "~/lib/codecs/original";
import { sourceEncoding } from "~/lib/codecs/types";
import { withExtension } from "~/lib/files";

export const defaultQuality = 90;

export function jpgName(name: string) {
  return withExtension(name, "jpg");
}

export async function toJpg(file: File, quality: number, signal?: AbortSignal) {
  const original = sourceEncoding(file) === "jpeg" ? await cleanOriginal(file, "jpeg") : undefined;
  if (original) return { blob: original, name: file.name, kept: true };
  const { blob } = await encodeImage(file, { format: "jpeg", quality }, { signal });
  return { blob, name: jpgName(file.name), kept: false };
}
