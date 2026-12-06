import { describe, expect, it } from "vitest";
import {
  defaultWidth,
  fitSpan,
  frameBudget,
  gifDimensions,
  gifHeight,
  gifName,
  longestSpan,
  memoryBudget,
  openingSpan,
  rateChoices,
  widthChoices,
} from "./logic";

const megabyte = 1024 * 1024;
const landscape = { width: 1280, height: 720 };
const portrait = { width: 720, height: 1280 };

describe("size", () => {
  it("offers the usual widths, never wider than the video", () => {
    expect(widthChoices(1920)).toEqual([320, 480, 640]);
    expect(widthChoices(641)).toEqual([320, 480, 640]);
    expect(widthChoices(400)).toEqual([320, 400]);
    expect(widthChoices(300)).toEqual([300]);
  });

  it("drops a width almost equal to the one before", () => {
    expect(widthChoices(500)).toEqual([320, 480]);
    expect(widthChoices(330)).toEqual([320]);
  });

  it("keeps the shape of the video", () => {
    expect(gifHeight(480, landscape)).toBe(270);
    expect(gifHeight(480, portrait)).toBe(853);
    expect(gifHeight(320, { width: 641, height: 361 })).toBe(180);
  });

  it("starts at 480 pixels, or narrower for tall videos", () => {
    expect(defaultWidth([320, 480, 640], landscape)).toBe(480);
    expect(defaultWidth([320, 480, 640], { width: 1124, height: 1124 })).toBe(480);
    expect(defaultWidth([320, 480, 640], portrait)).toBe(320);
    expect(defaultWidth([320, 400], { width: 400, height: 300 })).toBe(400);
    expect(defaultWidth([300], { width: 300, height: 2000 })).toBe(300);
  });
});

describe("smoothness", () => {
  it("only offers rates whose delay is a whole number of hundredths", () => {
    for (const rate of rateChoices(null)) expect(Number.isInteger(100 / rate)).toBe(true);
  });

  it("skips rates above what the video has", () => {
    expect(rateChoices(60)).toEqual([10, 20, 25]);
    expect(rateChoices(29.97)).toEqual([10, 20, 25]);
    expect(rateChoices(24.9)).toEqual([10, 20, 25]);
    expect(rateChoices(23.976)).toEqual([10, 20]);
    expect(rateChoices(15)).toEqual([10]);
    expect(rateChoices(5)).toEqual([10]);
  });
});

describe("memory", () => {
  it("scales the budget with the device, within limits", () => {
    expect(memoryBudget(8)).toBe(1024 * megabyte);
    expect(memoryBudget(4)).toBe(512 * megabyte);
    expect(memoryBudget(2)).toBe(256 * megabyte);
    expect(memoryBudget(0.5)).toBe(128 * megabyte);
    expect(memoryBudget(undefined)).toBe(512 * megabyte);
  });

  it("counts about nine times the raw pixels of every frame", () => {
    expect(frameBudget(480, 270, 512 * megabyte)).toBe(115);
    expect(frameBudget(640, 360, 1024 * megabyte)).toBe(129);
    expect(frameBudget(480, 853, 256 * megabyte)).toBe(18);
    expect(frameBudget(4000, 4000, 128 * megabyte)).toBe(2);
  });

  it("turns the frame budget into the longest span at each rate", () => {
    expect(longestSpan(480, 270, 10, 512 * megabyte)).toBe(11.5);
    expect(longestSpan(480, 270, 20, 512 * megabyte)).toBe(5.7);
    expect(longestSpan(640, 360, 25, 1024 * megabyte)).toBe(5.1);
    expect(Math.floor(longestSpan(640, 360, 25, 1024 * megabyte) * 25)).toBeLessThanOrEqual(129);
  });
});

describe("span", () => {
  it("starts with the first seconds", () => {
    expect(openingSpan(20, 11.5)).toEqual([0, 3]);
    expect(openingSpan(2, 11.5)).toEqual([0, 2]);
    expect(openingSpan(20, 1.2)).toEqual([0, 1.2]);
  });

  it("shortens the end when the new options allow less", () => {
    expect(fitSpan([4, 12], 5.7)).toEqual([4, 9.7]);
    expect(fitSpan([4, 6], 5.7)).toEqual([4, 6]);
  });
});

describe("file", () => {
  it("names the GIF after the video", () => {
    expect(gifName("perrito feliz.mp4")).toBe("perrito feliz.gif");
  });

  it("reads the size from the GIF header", () => {
    const header = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0xe0, 0x01, 0x0e, 0x01]);
    expect(gifDimensions(header)).toEqual({ width: 480, height: 270 });
    expect(gifDimensions(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});
