import { describe, expect, it } from "vitest";
import { distinctColors, encoderQuality, flatten, keepsPalette, psnr } from "./pixels";

const pixels = (...values: number[][]) => new Uint8ClampedArray(values.flat());

describe("distinctColors", () => {
  it("counts colors and stops past the limit", () => {
    expect(distinctColors(pixels([1, 2, 3, 255], [1, 2, 3, 255], [4, 5, 6, 255]), 256)).toBe(2);
    const many = pixels(...Array.from({ length: 1000 }, (_, index) => [index & 255, index >> 8, 0, 255]));
    expect(distinctColors(many, 256)).toBe(257);
  });

  it("tells colors with different transparency apart", () => {
    expect(distinctColors(pixels([0, 0, 0, 255], [0, 0, 0, 0]), 256)).toBe(2);
  });
});

describe("flatten", () => {
  it("puts see-through pixels on white and says so", () => {
    const data = pixels([200, 100, 0, 255], [0, 0, 0, 0], [0, 0, 0, 128]);
    expect(flatten(data)).toBe(true);
    expect([...data]).toEqual([200, 100, 0, 255, 255, 255, 255, 255, 127, 127, 127, 255]);
  });

  it("leaves opaque images as they are", () => {
    const data = pixels([10, 20, 30, 255]);
    expect(flatten(data)).toBe(false);
    expect([...data]).toEqual([10, 20, 30, 255]);
  });
});

describe("psnr", () => {
  it("is infinite for identical images", () => {
    expect(psnr(pixels([1, 2, 3, 255]), pixels([1, 2, 3, 255]))).toBe(Infinity);
  });

  it("measures the difference in decibels", () => {
    expect(psnr(pixels([0, 0, 0, 255]), pixels([16, 16, 16, 255]))).toBeCloseTo(25.3, 2);
  });

  it("ignores the color of fully transparent pixels", () => {
    expect(psnr(pixels([0, 0, 0, 0]), pixels([255, 255, 255, 0]))).toBe(Infinity);
  });
});

describe("keepsPalette", () => {
  it("keeps 256 colors when the image stays faithful", () => {
    expect(keepsPalette(36.2, 75)).toBe(true);
    expect(keepsPalette(33.9, 75)).toBe(false);
    expect(keepsPalette(33.9, 50)).toBe(true);
  });

  it("never reduces colors at the top quality", () => {
    expect(keepsPalette(Infinity, 100)).toBe(false);
  });
});

describe("encoderQuality", () => {
  it("keeps the quality for JPG and WebP, within 1 to 100", () => {
    expect(encoderQuality("jpeg", 75)).toBe(75);
    expect(encoderQuality("webp", 0)).toBe(1);
    expect(encoderQuality("jpeg", 120)).toBe(100);
  });

  it("lowers it for AVIF, which looks the same with less", () => {
    expect(encoderQuality("avif", 90)).toBe(60);
    expect(encoderQuality("avif", 75)).toBe(50);
    expect(encoderQuality("avif", 100)).toBe(67);
  });
});
