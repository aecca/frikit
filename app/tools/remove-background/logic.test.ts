import { describe, expect, it } from "vitest";
import {
  boxBlur,
  decontaminate,
  downloads,
  edgeColors,
  levels,
  modelInput,
  outputName,
  refineMask,
  smooth,
  unmix,
  workingSize,
} from "./logic";

describe("downloads", () => {
  it("pairs each runtime with the same model", () => {
    expect(downloads("webgpu")).toEqual([
      "onnxruntime-web@1.31.1/ort-wasm-simd-threaded.asyncify.wasm",
      "isnet-general-use-int8@71eff23/model_quantized.onnx",
    ]);
    expect(downloads("wasm")[0]).toBe("onnxruntime-web@1.31.1/ort-wasm-simd-threaded.wasm");
    expect(downloads("wasm")[1]).toBe(downloads("webgpu")[1]);
  });
});

describe("workingSize", () => {
  it("caps the long side at 4096 px", () => {
    expect(workingSize(8000, 6000)).toEqual({ width: 4096, height: 3072 });
    expect(workingSize(3000, 9000)).toEqual({ width: 1365, height: 4096 });
  });

  it("keeps smaller images as they are", () => {
    expect(workingSize(1500, 2000)).toEqual({ width: 1500, height: 2000 });
  });
});

describe("modelInput", () => {
  it("splits the channels into planes centered on zero", () => {
    const pixels = new Uint8ClampedArray([255, 0, 51, 255, 0, 255, 102, 128]);
    const input = modelInput(pixels, 2);
    expect(Array.from(input)).toEqual([0.5, -0.5, -0.5, 0.5, 0.2 - 0.5, 0.4 - 0.5].map((value) => Math.fround(value)));
  });
});

describe("levels", () => {
  it("clears haze and fills nearly solid areas", () => {
    expect(levels(0)).toBe(0);
    expect(levels(0.04)).toBe(0);
    expect(levels(0.5)).toBeCloseTo(0.5, 6);
    expect(levels(0.96)).toBe(1);
    expect(levels(1)).toBe(1);
  });

  it("rises smoothly in between", () => {
    const values = [0.1, 0.3, 0.5, 0.7, 0.9].map((value) => levels(value));
    values.slice(1).forEach((value, index) => expect(value).toBeGreaterThan(values[index]));
    expect(levels(0.3)).toBeLessThan(0.3);
    expect(levels(0.7)).toBeGreaterThan(0.7);
  });
});

describe("smooth", () => {
  it("keeps flat areas flat", () => {
    const flat = new Float32Array(25).fill(0.75);
    expect(Array.from(smooth(flat, 5, 5))).toEqual(Array(25).fill(0.75));
  });

  it("spreads a single dot over two pixels each way", () => {
    const dot = new Float32Array(49);
    dot[24] = 1;
    const result = smooth(dot, 7, 7);
    expect(result[24]).toBeCloseTo(36 / 256, 6);
    expect(result[23]).toBeCloseTo(24 / 256, 6);
    expect(result[22]).toBeCloseTo(6 / 256, 6);
    expect(result[21]).toBe(0);
    expect(result.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 6);
  });
});

describe("refineMask", () => {
  it("turns the model output into clean alpha", () => {
    const mask = new Float32Array(16).fill(0.03);
    expect(Array.from(refineMask(mask, 4, 4))).toEqual(Array(16).fill(0));
    mask.fill(0.97);
    expect(Array.from(refineMask(mask, 4, 4))).toEqual(Array(16).fill(255));
    mask.fill(0.5);
    expect(Array.from(refineMask(mask, 4, 4))).toEqual(Array(16).fill(128));
  });
});

describe("boxBlur", () => {
  it("averages what is inside the image near the edges", () => {
    const row = new Float32Array([0, 0, 9, 0, 0]);
    expect(Array.from(boxBlur(row, 5, 1, 1, 1))).toEqual([0, 3, 3, 3, 0]);
    expect(Array.from(boxBlur(new Float32Array([3, 0, 0]), 3, 1, 1, 1))).toEqual([1.5, 1, 0]);
  });

  it("blurs each channel on its own, in both directions", () => {
    const image = new Float32Array(3 * 3 * 2);
    image[(1 * 3 + 1) * 2] = 9;
    const result = boxBlur(image, 3, 3, 2, 1);
    expect(result[(1 * 3 + 1) * 2]).toBeCloseTo(1, 6);
    expect(result[0]).toBeCloseTo(9 / 4, 6);
    expect(Array.from(result.filter((_, index) => index % 2 === 1))).toEqual(Array(9).fill(0));
  });
});

describe("unmix", () => {
  it("recovers the subject color from a mixed edge pixel", () => {
    const mixed = 0.5 * 200 + 0.5 * 50;
    expect(unmix(mixed, 0.5, 200, 50)).toBeCloseTo(200, 6);
  });

  it("keeps solid pixels and stays within 0–255", () => {
    expect(unmix(120, 1, 30, 240)).toBe(120);
    expect(unmix(0, 0.5, 10, 255)).toBe(0);
    expect(unmix(255, 0.5, 250, 0)).toBe(255);
  });
});

describe("edgeColors and decontaminate", () => {
  const width = 16;
  const height = 4;
  const red = [220, 30, 30];
  const blue = [30, 60, 230];

  function scene() {
    const pixels = new Uint8ClampedArray(width * height * 4);
    const mask = new Uint8ClampedArray(width * height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = y * width + x;
        const alpha = x < 7 ? 1 : x === 7 ? 0.5 : 0;
        for (let channel = 0; channel < 3; channel += 1) {
          pixels[index * 4 + channel] = Math.round(alpha * red[channel] + (1 - alpha) * blue[channel]);
        }
        pixels[index * 4 + 3] = 255;
        mask[index] = Math.round(alpha * 255);
      }
    }
    return { pixels, mask };
  }

  it("estimates the subject and the background near the edge", () => {
    const { pixels, mask } = scene();
    const colors = edgeColors(pixels, mask, width, height);
    const edge = 7 * 3;
    expect(colors.foreground[edge]).toBeGreaterThan(200);
    expect(colors.foreground[edge + 2]).toBeLessThan(60);
    expect(colors.background[edge + 2]).toBeGreaterThan(200);
  });

  it("takes the old background out of half transparent pixels only", () => {
    const { pixels, mask } = scene();
    const colors = edgeColors(pixels, mask, width, height);
    const cutout = new Uint8ClampedArray(pixels);
    for (let index = 0; index < mask.length; index += 1) cutout[index * 4 + 3] = mask[index];
    decontaminate(cutout, width, height, colors, { width, height });
    const edge = (1 * width + 7) * 4;
    expect(pixels[edge + 2]).toBeGreaterThan(120);
    expect(cutout[edge]).toBeGreaterThan(200);
    expect(cutout[edge + 2]).toBeLessThan(60);
    const solid = (1 * width + 3) * 4;
    expect(Array.from(cutout.slice(solid, solid + 4))).toEqual([...red, 255]);
  });

  it("reads the colors at their own size", () => {
    const { pixels, mask } = scene();
    const colors = edgeColors(pixels, mask, width, height);
    const large = new Uint8ClampedArray(width * 2 * height * 2 * 4);
    for (let y = 0; y < height * 2; y += 1) {
      for (let x = 0; x < width * 2; x += 1) {
        const from = (Math.floor(y / 2) * width + Math.floor(x / 2)) * 4;
        large.set(pixels.subarray(from, from + 3), (y * width * 2 + x) * 4);
        large[(y * width * 2 + x) * 4 + 3] = mask[Math.floor(y / 2) * width + Math.floor(x / 2)];
      }
    }
    decontaminate(large, width * 2, height * 2, colors, { width, height });
    const edge = (2 * width * 2 + 15) * 4;
    expect(large[edge]).toBeGreaterThan(190);
    expect(large[edge + 2]).toBeLessThan(80);
  });
});

describe("outputName", () => {
  it("names the cutout in each language with the right extension", () => {
    expect(outputName("producto.jpeg", "transparent", "sin-fondo")).toBe("producto-sin-fondo.png");
    expect(outputName("produto.png", "white", "sem-fundo")).toBe("produto-sem-fundo.jpg");
    expect(outputName("shoe.webp", "color", "no-background")).toBe("shoe-no-background.jpg");
    expect(outputName("sin extension", "transparent", "sin-fondo")).toBe("sin extension-sin-fondo.png");
  });
});
