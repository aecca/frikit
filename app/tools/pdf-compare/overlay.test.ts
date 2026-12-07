import { describe, expect, it } from "vitest";
import { blend, type Pixels, type Tints } from "./overlay";

const tints: Tints = { onlyA: [200, 0, 0], onlyB: [0, 150, 0], both: [100, 100, 100] };

function image(width: number, height: number, ink: number[]): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  ink.forEach((dark, index) => {
    const value = 255 - Math.round(dark * 255);
    data.set([value, value, value, 255], index * 4);
  });
  return { data, width, height };
}

function pixel(pixels: Pixels, index: number) {
  return Array.from(pixels.data.slice(index * 4, index * 4 + 3));
}

describe("blend", () => {
  it("colors ink found only in A or only in B and greys the ink they share", () => {
    const { pixels, differing } = blend(image(4, 1, [1, 0, 1, 0]), image(4, 1, [1, 1, 0, 0]), tints);
    expect(pixel(pixels, 0)).toEqual([100, 100, 100]);
    expect(pixel(pixels, 1)).toEqual([0, 150, 0]);
    expect(pixel(pixels, 2)).toEqual([200, 0, 0]);
    expect(pixel(pixels, 3)).toEqual([255, 255, 255]);
    expect(differing).toBe(2);
  });

  it("finds no difference between identical pages", () => {
    const page = image(3, 2, [0, 0.4, 1, 1, 0.2, 0]);
    expect(blend(page, page, tints).differing).toBe(0);
  });

  it("covers the larger page when the sizes differ", () => {
    const { pixels, differing } = blend(image(1, 1, [1]), image(2, 2, [1, 0, 0, 1]), tints);
    expect([pixels.width, pixels.height]).toEqual([2, 2]);
    expect(pixel(pixels, 3)).toEqual([0, 150, 0]);
    expect(differing).toBe(1);
  });
});
