import type { Box, Size } from "~/lib/geometry";
import { fitWithin } from "~/lib/image";

export type Provider = "webgpu" | "wasm";
export type Format = "png" | "jpeg";
type EdgeColors = { foreground: Float32Array; background: Float32Array };

export const modelSide = 1024;
const largestSide = 4096;

const wideRadius = 32;
const narrowRadius = 3;

const runtime = "onnxruntime-web@1.31.1";
const model = "isnet-general-use-int8@71eff23/model_quantized.onnx";

export const runtimeFiles: Record<Provider, { glue: string; binary: string }> = {
  webgpu: {
    glue: `${runtime}/ort-wasm-simd-threaded.asyncify.mjs`,
    binary: `${runtime}/ort-wasm-simd-threaded.asyncify.wasm`,
  },
  wasm: {
    glue: `${runtime}/ort-wasm-simd-threaded.mjs`,
    binary: `${runtime}/ort-wasm-simd-threaded.wasm`,
  },
};

export function downloads(provider: Provider) {
  return [runtimeFiles[provider].binary, model];
}

export function workingSize(width: number, height: number): Size {
  return fitWithin(width, height, largestSide, largestSide);
}

const closeUpMargin = 0.08;
const closeUpSmallest = 256;
const closeUpWhole = 0.95;

function clamp(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, value));
}

export function subjectBounds(alpha: Uint8ClampedArray, side: number): Box | null {
  let left = side;
  let top = side;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      if (alpha[y * side + x] < 128) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

export function closeUpArea(alpha: Uint8ClampedArray, side: number, size: Size): Box | null {
  const found = subjectBounds(alpha, side);
  if (!found) return null;
  const scaleX = size.width / side;
  const scaleY = size.height / side;
  const span = Math.max(found.width * scaleX, found.height * scaleY, closeUpSmallest) * (1 + 2 * closeUpMargin);
  const width = Math.min(size.width, Math.round(span));
  const height = Math.min(size.height, Math.round(span));
  if (width >= size.width * closeUpWhole && height >= size.height * closeUpWhole) return null;
  const centerX = (found.x + found.width / 2) * scaleX;
  const centerY = (found.y + found.height / 2) * scaleY;
  return {
    x: Math.round(clamp(centerX - width / 2, 0, size.width - width)),
    y: Math.round(clamp(centerY - height / 2, 0, size.height - height)),
    width,
    height,
  };
}

export function letterbox(size: Size, side = modelSide): Box {
  const scale = side / Math.max(size.width, size.height);
  const width = clamp(Math.round(size.width * scale), 1, side);
  const height = clamp(Math.round(size.height * scale), 1, side);
  return { x: Math.floor((side - width) / 2), y: Math.floor((side - height) / 2), width, height };
}

export function modelInput(pixels: Uint8ClampedArray, count = modelSide * modelSide) {
  const input = new Float32Array(3 * count);
  for (let index = 0; index < count; index += 1) {
    input[index] = pixels[index * 4] / 255 - 0.5;
    input[count + index] = pixels[index * 4 + 1] / 255 - 0.5;
    input[2 * count + index] = pixels[index * 4 + 2] / 255 - 0.5;
  }
  return input;
}

const taps = [1, 4, 6, 4, 1];

function clampIndex(index: number, length: number) {
  return index < 0 ? 0 : index >= length ? length - 1 : index;
}

export function smooth(values: Float32Array, width: number, height: number) {
  const across = new Float32Array(values.length);
  const result = new Float32Array(values.length);
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      for (let tap = 0; tap < 5; tap += 1) sum += taps[tap] * values[row + clampIndex(x + tap - 2, width)];
      across[row + x] = sum / 16;
    }
  }
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      for (let tap = 0; tap < 5; tap += 1) sum += taps[tap] * across[clampIndex(y + tap - 2, height) * width + x];
      result[y * width + x] = sum / 16;
    }
  }
  return result;
}

export function levels(value: number, low = 0.05, high = 0.95) {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

export function refineMask(mask: Float32Array, width: number, height: number) {
  const smoothed = smooth(mask, width, height);
  const alpha = new Uint8ClampedArray(smoothed.length);
  for (let index = 0; index < smoothed.length; index += 1) alpha[index] = Math.round(levels(smoothed[index]) * 255);
  return alpha;
}

export function boxBlur(values: Float32Array, width: number, height: number, channels: number, radius: number) {
  const across = new Float32Array(values.length);
  const result = new Float32Array(values.length);
  const sums = new Float64Array((Math.max(width, height) + 1) * channels);
  for (let y = 0; y < height; y += 1) {
    const row = y * width * channels;
    for (let x = 0; x < width; x += 1) {
      for (let channel = 0; channel < channels; channel += 1) {
        sums[(x + 1) * channels + channel] = sums[x * channels + channel] + values[row + x * channels + channel];
      }
    }
    for (let x = 0; x < width; x += 1) {
      const from = Math.max(0, x - radius);
      const to = Math.min(width, x + radius + 1);
      for (let channel = 0; channel < channels; channel += 1) {
        across[row + x * channels + channel] = (sums[to * channels + channel] - sums[from * channels + channel]) / (to - from);
      }
    }
  }
  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < height; y += 1) {
      for (let channel = 0; channel < channels; channel += 1) {
        sums[(y + 1) * channels + channel] = sums[y * channels + channel] + across[(y * width + x) * channels + channel];
      }
    }
    for (let y = 0; y < height; y += 1) {
      const from = Math.max(0, y - radius);
      const to = Math.min(height, y + radius + 1);
      for (let channel = 0; channel < channels; channel += 1) {
        result[(y * width + x) * channels + channel] =
          (sums[to * channels + channel] - sums[from * channels + channel]) / (to - from);
      }
    }
  }
  return result;
}

export function unmix(color: number, alpha: number, foreground: number, background: number) {
  const estimate = foreground + alpha * (color - alpha * foreground - (1 - alpha) * background);
  return Math.min(255, Math.max(0, estimate));
}

function blurFusion(
  foreground: Float32Array,
  background: Float32Array,
  alpha: Float32Array,
  width: number,
  height: number,
  radius: number,
): EdgeColors {
  const weighted = new Float32Array(foreground.length);
  const rest = new Float32Array(background.length);
  for (let index = 0; index < alpha.length; index += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      weighted[index * 3 + channel] = foreground[index * 3 + channel] * alpha[index];
      rest[index * 3 + channel] = background[index * 3 + channel] * (1 - alpha[index]);
    }
  }
  const coverage = boxBlur(alpha, width, height, 1, radius);
  const blurredForeground = boxBlur(weighted, width, height, 3, radius);
  const blurredBackground = boxBlur(rest, width, height, 3, radius);
  for (let index = 0; index < alpha.length; index += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      blurredForeground[index * 3 + channel] /= coverage[index] + 1e-5;
      blurredBackground[index * 3 + channel] /= 1 - coverage[index] + 1e-5;
    }
  }
  return { foreground: blurredForeground, background: blurredBackground };
}

export function edgeColors(pixels: Uint8ClampedArray, mask: Uint8ClampedArray, width: number, height: number) {
  const count = width * height;
  const image = new Float32Array(count * 3);
  const alpha = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    for (let channel = 0; channel < 3; channel += 1) image[index * 3 + channel] = pixels[index * 4 + channel];
    alpha[index] = mask[index] / 255;
  }
  const wide = blurFusion(image, image, alpha, width, height, wideRadius);
  const estimate = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      const at = index * 3 + channel;
      estimate[at] = unmix(image[at], alpha[index], wide.foreground[at], wide.background[at]);
    }
  }
  return blurFusion(estimate, wide.background, alpha, width, height, narrowRadius);
}

function samples(target: number, source: number) {
  const low = new Int32Array(target);
  const high = new Int32Array(target);
  const weight = new Float32Array(target);
  for (let index = 0; index < target; index += 1) {
    const position = Math.min(source - 1, Math.max(0, ((index + 0.5) * source) / target - 0.5));
    low[index] = Math.floor(position);
    high[index] = Math.min(source - 1, low[index] + 1);
    weight[index] = position - low[index];
  }
  return { low, high, weight };
}

export function decontaminate(data: Uint8ClampedArray, width: number, height: number, colors: EdgeColors, colorsSize: Size) {
  const columns = samples(width, colorsSize.width);
  const rows = samples(height, colorsSize.height);
  const sample = (field: Float32Array, x: number, y: number, channel: number) => {
    const top = rows.low[y] * colorsSize.width;
    const bottom = rows.high[y] * colorsSize.width;
    const left = columns.low[x];
    const right = columns.high[x];
    const upper = field[(top + left) * 3 + channel] * (1 - columns.weight[x]) + field[(top + right) * 3 + channel] * columns.weight[x];
    const lower =
      field[(bottom + left) * 3 + channel] * (1 - columns.weight[x]) + field[(bottom + right) * 3 + channel] * columns.weight[x];
    return upper * (1 - rows.weight[y]) + lower * rows.weight[y];
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      const alpha = data[at + 3];
      if (alpha === 0 || alpha === 255) continue;
      for (let channel = 0; channel < 3; channel += 1) {
        const foreground = sample(colors.foreground, x, y, channel);
        const background = sample(colors.background, x, y, channel);
        data[at + channel] = unmix(data[at + channel], alpha / 255, foreground, background);
      }
    }
  }
}
