import type { Encoding } from "./types";

export function distinctColors(data: Uint8ClampedArray, limit: number) {
  const pixels = new Uint32Array(data.buffer, data.byteOffset, data.length >> 2);
  const seen = new Set<number>();
  for (let index = 0; index < pixels.length && seen.size <= limit; index += 1) seen.add(pixels[index]);
  return seen.size;
}

export function flatten(data: Uint8ClampedArray) {
  let transparent = false;
  for (let index = 3; index < data.length; index += 4) {
    const alpha = data[index];
    if (alpha === 255) continue;
    transparent = true;
    const white = 255 - alpha;
    data[index - 3] = (data[index - 3] * alpha) / 255 + white;
    data[index - 2] = (data[index - 2] * alpha) / 255 + white;
    data[index - 1] = (data[index - 1] * alpha) / 255 + white;
    data[index] = 255;
  }
  return transparent;
}

export function psnr(original: Uint8ClampedArray, other: Uint8ClampedArray) {
  let squared = 0;
  for (let index = 0; index < original.length; index += 4) {
    const alphaA = original[index + 3];
    const alphaB = other[index + 3];
    for (let channel = 0; channel < 3; channel += 1) {
      const difference = (original[index + channel] * alphaA - other[index + channel] * alphaB) / 255;
      squared += difference * difference;
    }
    squared += (alphaA - alphaB) * (alphaA - alphaB);
  }
  const mse = squared / Math.max(1, original.length);
  return mse === 0 ? Infinity : 10 * Math.log10((255 * 255) / mse);
}

export function keepsPalette(fidelity: number, quality: number) {
  return quality < 100 && fidelity >= 28 + quality / 10;
}

export function encoderQuality(format: Encoding, quality: number) {
  const clamped = Math.min(100, Math.max(1, Math.round(quality)));
  return format === "avif" ? Math.round((clamped * 2) / 3) : clamped;
}
