import { describe, expect, it } from "vitest";
import { type Crop, shownSize } from "~/lib/crop";
import { cropFormat, croppedName, presetCrop, presetRatio, sizeAtRatio, sourceCrop } from "./logic";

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
  it("turns presets into width over height", () => {
    expect(presetRatio("free")).toBeUndefined();
    expect(presetRatio("1:1")).toBe(1);
    expect(presetRatio("4:5")).toBe(0.8);
    expect(presetRatio("9:16")).toBe(9 / 16);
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
