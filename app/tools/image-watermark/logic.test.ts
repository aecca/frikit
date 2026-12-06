import { describe, expect, it } from "vitest";
import {
  isPosition,
  markSize,
  outputFormat,
  outputName,
  placeMark,
  positions,
  radians,
  rotationWhenTiled,
  textHeight,
  tileCenters,
  tileStep,
  turnedSize,
} from "./logic";

describe("markSize", () => {
  it("sizes a text from the short side of the image", () => {
    const text = { width: 500, height: textHeight };
    expect(markSize({ width: 4000, height: 3000 }, text, "text", 0.25)).toEqual({ width: 1125, height: 225 });
    expect(markSize({ width: 3000, height: 4000 }, text, "text", 0.25)).toEqual({ width: 1125, height: 225 });
  });

  it("looks the same on big and small photos", () => {
    const logo = { width: 300, height: 100 };
    const big = markSize({ width: 6000, height: 4000 }, logo, "logo", 0.3);
    const small = markSize({ width: 600, height: 400 }, logo, "logo", 0.3);
    expect(big.width / 6000).toBeCloseTo(small.width / 600, 10);
    expect(big.height / 4000).toBeCloseTo(small.height / 400, 10);
  });

  it("gives the longest side of a logo the chosen share", () => {
    expect(markSize({ width: 1000, height: 800 }, { width: 50, height: 200 }, "logo", 0.5)).toEqual({ width: 100, height: 400 });
  });

  it("keeps the mark inside the image", () => {
    const long = markSize({ width: 400, height: 1000 }, { width: 3000, height: textHeight }, "text", 0.5);
    expect(long.width).toBeCloseTo(360);
    expect(long.height).toBeCloseTo(12);
    const tall = markSize({ width: 2000, height: 200 }, { width: 10, height: 100 }, "logo", 1.2);
    expect(tall.height).toBeCloseTo(180);
    expect(tall.width).toBeCloseTo(18);
  });

  it("keeps a turned mark inside the image without changing its shape", () => {
    const angle = radians(45);
    const turned = markSize({ width: 1000, height: 1000 }, { width: 2000, height: textHeight }, "text", 0.5, angle);
    const box = turnedSize(turned, angle);
    expect(box.width).toBeCloseTo(900);
    expect(box.height).toBeCloseTo(900);
    expect(turned.width / turned.height).toBeCloseTo(20);
  });
});

describe("rotation", () => {
  it("measures the box around a turned mark", () => {
    expect(turnedSize({ width: 200, height: 40 }, 0)).toEqual({ width: 200, height: 40 });
    const upright = turnedSize({ width: 200, height: 40 }, radians(90));
    expect(upright.width).toBeCloseTo(40);
    expect(upright.height).toBeCloseTo(200);
    expect(turnedSize({ width: 100, height: 100 }, radians(-45)).width).toBeCloseTo(141.42, 2);
  });

  it("tilts a new mosaic and straightens it back", () => {
    expect(rotationWhenTiled(true, 0)).toBe(-30);
    expect(rotationWhenTiled(false, -30)).toBe(0);
  });

  it("keeps a rotation the person chose", () => {
    expect(rotationWhenTiled(true, 15)).toBe(15);
    expect(rotationWhenTiled(false, 45)).toBe(45);
  });
});

describe("placeMark", () => {
  const image = { width: 1000, height: 500 };
  const mark = { width: 100, height: 50 };

  it("places the mark in each of the nine spots with a margin", () => {
    const spots = Object.fromEntries(positions.map((position) => [position, placeMark(image, mark, position)]));
    expect(spots).toEqual({
      "top-left": { x: 20, y: 20 },
      "top-center": { x: 450, y: 20 },
      "top-right": { x: 880, y: 20 },
      "middle-left": { x: 20, y: 225 },
      "middle-center": { x: 450, y: 225 },
      "middle-right": { x: 880, y: 225 },
      "bottom-left": { x: 20, y: 430 },
      "bottom-center": { x: 450, y: 430 },
      "bottom-right": { x: 880, y: 430 },
    });
  });

  it("knows its positions", () => {
    expect(isPosition("bottom-right")).toBe(true);
    expect(isPosition("bottom")).toBe(false);
    expect(isPosition(undefined)).toBe(false);
  });
});

describe("tiles", () => {
  it("leaves half the mark's longest side between tiles", () => {
    expect(tileStep({ width: 200, height: 40 })).toEqual({ width: 300, height: 140 });
  });

  it("covers the whole image, corners included", () => {
    const image = { width: 1200, height: 800 };
    const mark = { width: 200, height: 40 };
    const centers = tileCenters(image, mark, 0);
    const step = tileStep(mark);
    for (const [left, top] of [
      [0, 0],
      [1200, 0],
      [0, 800],
      [1200, 800],
      [600, 400],
    ]) {
      const near = centers.some(
        (center) => Math.abs(center.x + 600 - left) <= step.width && Math.abs(center.y + 400 - top) <= step.height,
      );
      expect(near).toBe(true);
    }
  });

  it("starts from the center, offsets every other row and skips tiles outside the image", () => {
    const centers = tileCenters({ width: 1000, height: 1000 }, { width: 100, height: 100 });
    expect(centers).toContainEqual({ x: 0, y: 0 });
    expect(centers).toContainEqual({ x: 75, y: 150 });
    const radius = Math.hypot(50, 50);
    const cos = Math.cos(-Math.PI / 6);
    const sin = Math.sin(-Math.PI / 6);
    for (const { x, y } of centers) {
      const left = 500 + x * cos - y * sin;
      const top = 500 + x * sin + y * cos;
      expect(left).toBeGreaterThanOrEqual(-radius);
      expect(left).toBeLessThanOrEqual(1000 + radius);
      expect(top).toBeGreaterThanOrEqual(-radius);
      expect(top).toBeLessThanOrEqual(1000 + radius);
    }
    expect(centers.length).toBeLessThan(120);
  });
});

describe("output", () => {
  it("keeps JPG, PNG and WebP, and turns the rest into something a browser can write", () => {
    expect(outputFormat("image/jpeg", "a.jpg")).toBe("jpeg");
    expect(outputFormat("image/png", "a.png")).toBe("png");
    expect(outputFormat("image/webp", "a.webp")).toBe("webp");
    expect(outputFormat("", "a.JPEG")).toBe("jpeg");
    expect(outputFormat("image/gif", "a.gif")).toBe("png");
    expect(outputFormat("image/bmp", "a.bmp")).toBe("png");
    expect(outputFormat("image/heic", "a.heic")).toBe("jpeg");
    expect(outputFormat("image/avif", "a.avif")).toBe("jpeg");
  });

  it("adds a suffix in the person's language", () => {
    expect(outputName("playa.jpeg", "jpeg", "marca")).toBe("playa-marca.jpg");
    expect(outputName("logo.final.png", "png", "watermarked")).toBe("logo.final-watermarked.png");
    expect(outputName("IMG_0001.HEIC", "jpeg", "marca")).toBe("IMG_0001-marca.jpg");
  });
});
