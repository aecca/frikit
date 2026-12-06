import { encodeImage } from "~/lib/codecs/client";
import { cleanOriginal } from "~/lib/codecs/original";
import { type Encoding, encodings, sourceEncoding } from "~/lib/codecs/types";
import { withExtension } from "~/lib/files";
import { decodeImage, encodeCanvas, paint } from "~/lib/image";

export const targets: Encoding[] = ["jpeg", "png", "webp", "avif"];

export const white = "#ffffff";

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

export function paintsBackground(target: Encoding, background: string) {
  return target === "jpeg" && background.toLowerCase() !== white;
}

async function onBackground(file: File, background: string) {
  const image = await decodeImage(file);
  try {
    const canvas = paint(image, image.width, image.height, background);
    try {
      return await encodeCanvas(canvas, "png");
    } finally {
      canvas.width = 0;
    }
  } finally {
    image.close();
  }
}

export async function convertOnColor(file: File, quality: number, background: string, signal?: AbortSignal) {
  const flat = await onBackground(file, background);
  signal?.throwIfAborted();
  const { blob } = await encodeImage(flat, { format: "jpeg", quality }, { signal });
  return { blob, name: convertedName(file.name, "jpeg"), kept: false, flattened: true };
}
