import { baseName, extensionOf } from "~/lib/files";
import { fitWithin } from "~/lib/image";
import type { Lang } from "~/lib/paths";

export type Scale = 2 | 4;
export type Provider = "webgpu" | "wasm";
export type Tile = { x: number; y: number; width: number; height: number };
export type Plan = { scale: Scale; input: { width: number; height: number }; output: { width: number; height: number }; reduced: boolean };

export const scales: Scale[] = [2, 4];
export const largestOutput = 4096;
export const tileSide = 192;
export const overlap = 24;

const unit = 8;
const runtime = "onnxruntime-web@1.31.1";
const suffixes: Record<Lang, string> = { es: "ampliada", pt: "ampliada", en: "upscaled" };

export const runtimeFiles: Record<Provider, { glue: string; binary: string }> = {
  webgpu: { glue: `${runtime}/ort-wasm-simd-threaded.asyncify.mjs`, binary: `${runtime}/ort-wasm-simd-threaded.asyncify.wasm` },
  wasm: { glue: `${runtime}/ort-wasm-simd-threaded.mjs`, binary: `${runtime}/ort-wasm-simd-threaded.wasm` },
};

export const modelFiles: Record<Scale, string> = {
  2: "swin2sr-lightweight-x2-64@92a21ac/model.onnx",
  4: "swin2sr-compressed-sr-x4-48@7d3f224/model.onnx",
};

export function downloads(provider: Provider) {
  return [runtimeFiles[provider].binary, modelFiles[2], modelFiles[4]];
}

export function roundUp(value: number, step = unit) {
  return Math.ceil(value / step) * step;
}

export function canUpscale(width: number, height: number) {
  return Math.max(width, height) < largestOutput;
}

export function scalesFor(width: number, height: number): Scale[] {
  return Math.max(width, height) * 2 < largestOutput ? scales : [2];
}

export function plan(width: number, height: number, scale: Scale): Plan {
  const input = fitWithin(width, height, largestOutput / scale, largestOutput / scale);
  const reduced = input.width !== width || input.height !== height;
  return { scale, input, output: { width: input.width * scale, height: input.height * scale }, reduced };
}

function starts(length: number, side: number) {
  if (length <= side) return [0];
  const step = side - overlap;
  const count = Math.ceil((length - side) / step) + 1;
  return Array.from({ length: count }, (_, index) => Math.min(index * step, length - side));
}

export function tiles(width: number, height: number, side = tileSide): Tile[] {
  const tileWidth = Math.min(side, width);
  const tileHeight = Math.min(side, height);
  return starts(height, tileHeight).flatMap((y) => starts(width, tileWidth).map((x) => ({ x, y, width: tileWidth, height: tileHeight })));
}

export function padded(pixels: Uint8ClampedArray, width: number, height: number) {
  const paddedWidth = roundUp(width);
  const paddedHeight = roundUp(height);
  if (paddedWidth === width && paddedHeight === height) return { pixels, width, height };
  const result = new Uint8ClampedArray(paddedWidth * paddedHeight * 4);
  for (let y = 0; y < paddedHeight; y += 1) {
    const from = Math.min(y, height - 1) * width;
    for (let x = 0; x < paddedWidth; x += 1) {
      const source = (from + Math.min(x, width - 1)) * 4;
      const target = (y * paddedWidth + x) * 4;
      result[target] = pixels[source];
      result[target + 1] = pixels[source + 1];
      result[target + 2] = pixels[source + 2];
      result[target + 3] = pixels[source + 3];
    }
  }
  return { pixels: result, width: paddedWidth, height: paddedHeight };
}

export function tileInput(pixels: Uint8ClampedArray, width: number, tile: Tile) {
  const count = tile.width * tile.height;
  const input = new Float32Array(3 * count);
  for (let y = 0; y < tile.height; y += 1) {
    for (let x = 0; x < tile.width; x += 1) {
      const source = ((tile.y + y) * width + tile.x + x) * 4;
      const target = y * tile.width + x;
      input[target] = pixels[source] / 255;
      input[count + target] = pixels[source + 1] / 255;
      input[2 * count + target] = pixels[source + 2] / 255;
    }
  }
  return input;
}

function ramp(position: number, length: number) {
  return length <= 0 ? 1 : Math.min(1, (position + 0.5) / length);
}

export function blendTile(
  output: Uint8ClampedArray,
  size: { width: number; height: number },
  result: Float32Array,
  tile: Tile,
  scale: Scale,
) {
  const tileWidth = tile.width * scale;
  const tileHeight = tile.height * scale;
  const count = tileWidth * tileHeight;
  const left = tile.x > 0 ? overlap * scale : 0;
  const top = tile.y > 0 ? overlap * scale : 0;
  const originX = tile.x * scale;
  const originY = tile.y * scale;
  for (let y = 0; y < tileHeight; y += 1) {
    const outputY = originY + y;
    if (outputY >= size.height) break;
    const vertical = ramp(y, top);
    for (let x = 0; x < tileWidth; x += 1) {
      const outputX = originX + x;
      if (outputX >= size.width) break;
      const weight = vertical * ramp(x, left);
      const source = y * tileWidth + x;
      const target = (outputY * size.width + outputX) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const value = Math.min(1, Math.max(0, result[channel * count + source])) * 255;
        output[target + channel] = weight >= 1 ? value : output[target + channel] * (1 - weight) + value * weight;
      }
      output[target + 3] = 255;
    }
  }
}

export function outputType(type: string) {
  return type === "image/png" ? "image/png" : "image/jpeg";
}

export function outputName(name: string, type: string, lang: Lang) {
  const extension = outputType(type) === "image/png" ? "png" : extensionOf(name) === "jpeg" ? "jpeg" : "jpg";
  return `${baseName(name)}-${suffixes[lang]}.${extension}`;
}
