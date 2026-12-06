import { describe, expect, it } from "vitest";
import {
  blendTile,
  canUpscale,
  downloads,
  outputName,
  outputType,
  overlap,
  padded,
  plan,
  roundUp,
  scalesFor,
  tileInput,
  tiles,
} from "./logic";

describe("downloads", () => {
  it("pairs each runtime with both models", () => {
    expect(downloads("webgpu")).toEqual([
      "onnxruntime-web@1.31.1/ort-wasm-simd-threaded.asyncify.wasm",
      "swin2sr-lightweight-x2-64@92a21ac/model.onnx",
      "swin2sr-compressed-sr-x4-48@7d3f224/model.onnx",
    ]);
    expect(downloads("wasm")[0]).toBe("onnxruntime-web@1.31.1/ort-wasm-simd-threaded.wasm");
    expect(downloads("wasm").slice(1)).toEqual(downloads("webgpu").slice(1));
  });
});

describe("sizes", () => {
  it("upscales images below 4096 px", () => {
    expect(canUpscale(4095, 100)).toBe(true);
    expect(canUpscale(100, 4096)).toBe(false);
  });

  it("offers ×4 only while it gives more than ×2", () => {
    expect(scalesFor(1024, 768)).toEqual([2, 4]);
    expect(scalesFor(2047, 900)).toEqual([2, 4]);
    expect(scalesFor(2048, 900)).toEqual([2]);
  });

  it("keeps small images whole", () => {
    expect(plan(1024, 768, 2)).toEqual({
      scale: 2,
      input: { width: 1024, height: 768 },
      output: { width: 2048, height: 1536 },
      reduced: false,
    });
    expect(plan(1024, 1024, 4).output).toEqual({ width: 4096, height: 4096 });
  });

  it("reduces the input so the result stays within 4096 px", () => {
    expect(plan(3000, 1500, 2)).toEqual({
      scale: 2,
      input: { width: 2048, height: 1024 },
      output: { width: 4096, height: 2048 },
      reduced: true,
    });
    expect(plan(1500, 3000, 4).output).toEqual({ width: 2048, height: 4096 });
  });

  it("rounds up to the model's multiple of 8", () => {
    expect(roundUp(1)).toBe(8);
    expect(roundUp(16)).toBe(16);
    expect(roundUp(17)).toBe(24);
  });
});

describe("tiles", () => {
  it("covers the image with overlapping tiles that end at the edge", () => {
    const list = tiles(400, 192, 192);
    expect(list.map((tile) => tile.x)).toEqual([0, 168, 208]);
    expect(list.every((tile) => tile.y === 0 && tile.width === 192 && tile.height === 192)).toBe(true);
    expect(list[1].x - list[0].x).toBe(192 - overlap);
  });

  it("uses one tile for small images", () => {
    expect(tiles(64, 40, 192)).toEqual([{ x: 0, y: 0, width: 64, height: 40 }]);
  });

  it("covers every pixel", () => {
    const width = 500;
    const height = 330;
    const covered = new Uint8Array(width * height);
    for (const tile of tiles(width, height, 192)) {
      for (let y = tile.y; y < tile.y + tile.height; y += 1) covered.fill(1, y * width + tile.x, y * width + tile.x + tile.width);
    }
    expect(covered.every((value) => value === 1)).toBe(true);
  });
});

describe("padded", () => {
  it("repeats the last row and column up to a multiple of 8", () => {
    const pixels = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
    const result = padded(pixels, 2, 1);
    expect(result.width).toBe(8);
    expect(result.height).toBe(8);
    expect(Array.from(result.pixels.slice(4 * 7, 4 * 8))).toEqual([40, 50, 60, 255]);
    expect(Array.from(result.pixels.slice(4 * 8 * 7, 4 * 8 * 7 + 4))).toEqual([10, 20, 30, 255]);
  });

  it("keeps images that already fit", () => {
    const pixels = new Uint8ClampedArray(8 * 8 * 4);
    expect(padded(pixels, 8, 8).pixels).toBe(pixels);
  });
});

describe("tileInput", () => {
  it("splits the tile into color planes between 0 and 1", () => {
    const pixels = new Uint8ClampedArray([0, 0, 0, 255, 255, 51, 102, 255, 0, 0, 0, 255, 0, 0, 0, 255]);
    const input = tileInput(pixels, 2, { x: 1, y: 0, width: 1, height: 1 });
    expect(Array.from(input)).toEqual([1, 0.2, 0.4].map((value) => Math.fround(value)));
  });
});

describe("blendTile", () => {
  function solid(value: number, side: number) {
    return new Float32Array(3 * side * side).fill(value);
  }

  it("writes the first tile as it is", () => {
    const size = { width: 4, height: 4 };
    const output = new Uint8ClampedArray(4 * 4 * 4);
    blendTile(output, size, solid(0.5, 4), { x: 0, y: 0, width: 2, height: 2 }, 2);
    expect(Array.from(output.slice(0, 4))).toEqual([128, 128, 128, 255]);
    expect(Array.from(output.slice(-4))).toEqual([128, 128, 128, 255]);
  });

  it("fades into earlier tiles across the overlap", () => {
    const side = (overlap + 8) * 2;
    const size = { width: side + 16, height: side };
    const output = new Uint8ClampedArray(size.width * size.height * 4);
    blendTile(output, size, solid(0, side), { x: 0, y: 0, width: side / 2, height: side / 2 }, 2);
    blendTile(output, size, solid(1, side), { x: 8, y: 0, width: side / 2, height: side / 2 }, 2);
    const row = Array.from({ length: size.width }, (_, x) => output[x * 4]);
    expect(row[0]).toBe(0);
    expect(row[15]).toBe(0);
    expect(row[16]).toBeLessThan(10);
    expect(row[16 + overlap]).toBeGreaterThan(100);
    expect(row[16 + overlap]).toBeLessThan(155);
    expect(row[16 + overlap * 2 - 1]).toBeGreaterThan(245);
    expect(row.at(-1)).toBe(255);
    for (let x = 1; x < row.length; x += 1) expect(row[x]).toBeGreaterThanOrEqual(row[x - 1]);
  });

  it("clamps what the model gives outside 0–1", () => {
    const size = { width: 2, height: 2 };
    const output = new Uint8ClampedArray(2 * 2 * 4);
    blendTile(output, size, new Float32Array(12).fill(1.4), { x: 0, y: 0, width: 1, height: 1 }, 2);
    expect(output[0]).toBe(255);
    blendTile(output, size, new Float32Array(12).fill(-0.3), { x: 0, y: 0, width: 1, height: 1 }, 2);
    expect(output[0]).toBe(0);
  });
});

describe("output", () => {
  it("keeps PNG and saves everything else as JPG", () => {
    expect(outputType("image/png")).toBe("image/png");
    expect(outputType("image/webp")).toBe("image/jpeg");
    expect(outputType("image/heic")).toBe("image/jpeg");
  });

  it("adds a suffix to the original name", () => {
    expect(outputName("logo.png", "image/png", "ampliada")).toBe("logo-ampliada.png");
    expect(outputName("foto.jpeg", "image/jpeg", "ampliada")).toBe("foto-ampliada.jpeg");
    expect(outputName("IMG_1.HEIC", "image/heic", "upscaled")).toBe("IMG_1-upscaled.jpg");
    expect(outputName("captura.webp", "image/webp", "ampliada")).toBe("captura-ampliada.jpg");
  });
});
