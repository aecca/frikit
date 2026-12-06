import { describe, expect, it } from "vitest";
import { type Crop, shownSize } from "~/lib/crop";
import {
  cropFormat,
  cropOfSize,
  croppedName,
  fittedSize,
  presetCrop,
  presetLabel,
  presetRatio,
  sizeAtRatio,
  sourceCrop,
  straightenScale,
  turns,
} from "./logic";

const crop = (x: number, y: number, width: number, height: number, rotation: Crop["rotation"] = 0): Crop => ({
  x,
  y,
  width,
  height,
  rotation,
  flipX: false,
  flipY: false,
});

describe("presetRatio", () => {
  const landscape = { width: 4000, height: 3000 };

  it("turns presets into width over height, upright or lying down", () => {
    expect(presetRatio("free", true, landscape)).toBeUndefined();
    expect(presetRatio("original", true, landscape)).toBe(4 / 3);
    expect(presetRatio("1:1", false, landscape)).toBe(1);
    expect(presetRatio("4:5", true, landscape)).toBe(0.8);
    expect(presetRatio("4:5", false, landscape)).toBe(1.25);
    expect(presetRatio("9:16", false, landscape)).toBe(16 / 9);
  });

  it("names each preset the way it lies", () => {
    expect(presetLabel("4:5", true)).toBe("4:5");
    expect(presetLabel("4:5", false)).toBe("5:4");
    expect(presetLabel("9:16", false)).toBe("16:9");
    expect(presetLabel("1:1", false)).toBe("1:1");
    expect(turns("3:4")).toBe(true);
    expect(turns("1:1")).toBe(false);
    expect(turns("original")).toBe(false);
  });
});

describe("presetCrop", () => {
  it("takes the largest crop at the ratio, centered in the image", () => {
    expect(presetCrop({ width: 2048, height: 1536 }, 1)).toEqual({ x: 256, y: 0, width: 1536, height: 1536 });
    expect(presetCrop({ width: 2048, height: 1536 }, 16 / 9)).toEqual({ x: 0, y: 192, width: 2048, height: 1152 });
    expect(presetCrop({ width: 1000, height: 3000 }, 9 / 16)).toEqual({ x: 0, y: 611, width: 1000, height: 1778 });
  });

  it("stays inside the image when centered near an edge", () => {
    expect(presetCrop({ width: 2048, height: 1536 }, 4 / 5, { x: 10, y: 10 })).toEqual({
      x: 0,
      y: 0,
      width: 1229,
      height: 1536,
    });
    expect(presetCrop({ width: 2048, height: 1536 }, 1, { x: 2040, y: 700 })).toEqual({
      x: 512,
      y: 0,
      width: 1536,
      height: 1536,
    });
  });
});

describe("sizeAtRatio", () => {
  it("keeps whole pixels at the ratio inside the bounds", () => {
    expect(sizeAtRatio(1080, { width: 1920, height: 1080 }, 4 / 5)).toEqual({ width: 864, height: 1080 });
    expect(sizeAtRatio(1080, { width: 4000, height: 3000 }, 4 / 5)).toEqual({ width: 1080, height: 1350 });
    expect(sizeAtRatio(5, { width: 1, height: 1 }, 16 / 9)).toEqual({ width: 1, height: 1 });
  });
});

describe("sourceCrop", () => {
  const preview = { width: 1024, height: 768 };
  const source = { width: 4032, height: 3024 };

  it("turns preview pixels into whole pixels of the full image", () => {
    const result = sourceCrop(crop(100, 50, 512, 384), preview, source);
    expect(result).toEqual(crop(394, 197, 2016, 1512));
  });

  it("keeps a crop of the preview's own size as it is", () => {
    expect(sourceCrop(crop(10, 20, 300, 200), source, source)).toEqual(crop(10, 20, 300, 200));
  });

  it("clamps a crop that runs past the image", () => {
    expect(sourceCrop(crop(1000, 700, 100, 100), preview, source)).toEqual(crop(3938, 2756, 94, 268));
    expect(sourceCrop(crop(-20, -5, 100, 100), preview, source)).toEqual(crop(0, 0, 315, 374));
  });

  it("keeps the exact ratio of a preset", () => {
    const square = sourceCrop(crop(100, 100, 300, 300), preview, source, 1);
    expect(square.width).toBe(square.height);
    expect(square).toMatchObject({ x: 394, y: 394, width: 1181 });

    const portrait = sourceCrop(crop(266, 77, 491, 614), preview, source, 4 / 5);
    expect(Number.isInteger(portrait.width) && Number.isInteger(portrait.height)).toBe(true);
    expect(portrait.height).toBe(Math.round(portrait.width / 0.8));
    expect(portrait.x + portrait.width).toBeLessThanOrEqual(source.width);
    expect(portrait.y + portrait.height).toBeLessThanOrEqual(source.height);
  });

  it("measures a turned image on its turned sides", () => {
    expect(shownSize(preview, 90)).toEqual({ width: 768, height: 1024 });
    expect(sourceCrop(crop(0, 0, 768, 1024, 90), preview, source)).toEqual(crop(0, 0, 3024, 4032, 90));
  });
});

describe("output", () => {
  it("keeps JPG, PNG and WebP and writes the rest as PNG", () => {
    expect(cropFormat("image/jpeg")).toBe("jpeg");
    expect(cropFormat("image/webp")).toBe("webp");
    expect(cropFormat("image/png")).toBe("png");
    expect(cropFormat("image/gif")).toBe("png");
    expect(cropFormat("")).toBe("png");
  });

  it("names the file after the original", () => {
    const spanish = { fallbackName: "imagen", suffix: "recortada" };
    const english = { fallbackName: "image", suffix: "cropped" };
    expect(croppedName("foto.jpeg", "jpeg", spanish)).toBe("foto-recortada.jpg");
    expect(croppedName("IMG_2041.PNG", "png", spanish)).toBe("IMG_2041-recortada.png");
    expect(croppedName("my.holiday.webp", "webp", english)).toBe("my.holiday-cropped.webp");
    expect(croppedName("anim.gif", cropFormat("image/gif"), english)).toBe("anim-cropped.png");
    expect(croppedName("", "png", spanish)).toBe("imagen-recortada.png");
  });
});

describe("exact size", () => {
  const preview = { width: 1024, height: 768 };
  const source = { width: 4032, height: 3024 };
  const frame = { width: 4032, height: 3024 };

  it("follows the ratio from the side that was typed", () => {
    expect(fittedSize({ width: 1080 }, { width: 500, height: 500 }, frame, 4 / 5)).toEqual({ width: 1080, height: 1350 });
    expect(fittedSize({ height: 1920 }, { width: 500, height: 500 }, frame, 9 / 16)).toEqual({ width: 1080, height: 1920 });
    expect(fittedSize({ width: 9000 }, { width: 500, height: 500 }, frame, 1)).toEqual({ width: 3024, height: 3024 });
    expect(fittedSize({ width: 800 }, { width: 500, height: 300 }, frame)).toEqual({ width: 800, height: 300 });
  });

  it("gives back the exact pixels that were typed", () => {
    for (const size of [
      { width: 1080, height: 1350 },
      { width: 1081, height: 607 },
      { width: 333, height: 1999 },
    ]) {
      const resized = cropOfSize(crop(311.7, 129.3, 200, 200), size, preview, source);
      expect(sourceCrop(resized, preview, source)).toMatchObject(size);
    }
  });

  it("keeps the crop's center and stays inside the image", () => {
    const resized = cropOfSize(crop(900, 600, 100, 100), { width: 2000, height: 2000 }, preview, source);
    expect(resized.x + resized.width).toBeLessThanOrEqual(preview.width);
    expect(resized.y + resized.height).toBeLessThanOrEqual(preview.height);
    const centered = cropOfSize(crop(100, 100, 200, 200), { width: 800, height: 800 }, preview, source);
    expect(centered.x + centered.width / 2).toBeCloseTo(200, 10);
    expect(centered.y + centered.height / 2).toBeCloseTo(200, 10);
  });
});

describe("straightenScale", () => {
  it("grows the photo just enough to keep the corners filled", () => {
    expect(straightenScale({ width: 4000, height: 3000 }, 0)).toBe(1);
    const scale = straightenScale({ width: 4000, height: 3000 }, 10);
    const radians = (10 * Math.PI) / 180;
    expect(scale).toBeCloseTo(Math.cos(radians) + (4 / 3) * Math.sin(radians), 10);
    expect(straightenScale({ width: 3000, height: 4000 }, -10)).toBeCloseTo(scale, 10);
  });
});
