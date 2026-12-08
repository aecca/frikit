import { describe, expect, it } from "vitest";
import { inkFromPhoto, readKeptSignature, smoothPath } from "./signature";

function photo(width: number, height: number, paint: (x: number, y: number) => [number, number, number]) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      pixels.set([...paint(x, y), 255], at);
    }
  }
  return pixels;
}

describe("inkFromPhoto", () => {
  it("keeps only the ink, in its color, and crops away the paper and the desk", () => {
    const width = 400;
    const height = 200;
    const pixels = photo(width, height, (x, y) => {
      if (x < 20) return [30, 25, 20];
      const onStroke = Math.abs(y - (100 + 40 * Math.sin(x / 25))) < 3 && x > 100 && x < 300;
      if (onStroke) return [20, 40, 120];
      const paper = 215 + Math.round((x / width) * 30) + ((x * 31 + y * 17) % 7) - 3;
      return [paper, paper, paper - 5];
    });
    const ink = inkFromPhoto(pixels, width, height);
    expect(ink).not.toBeNull();
    if (!ink) return;
    expect(ink.width).toBeGreaterThan(195);
    expect(ink.width).toBeLessThan(215);
    expect(ink.height).toBeGreaterThan(80);
    expect(ink.height).toBeLessThan(100);
    expect([...ink.pixels.slice(0, 3)]).toEqual([20, 40, 120]);
    expect(ink.pixels[3]).toBe(0);
    const opaque = Array.from({ length: ink.width * ink.height }, (_, index) => ink.pixels[index * 4 + 3]).filter((alpha) => alpha === 255);
    expect(opaque.length).toBeGreaterThan(1000);
  });

  it("finds nothing on a blank or busy photo", () => {
    expect(inkFromPhoto(photo(50, 50, () => [240, 240, 240]), 50, 50)).toBeNull();
    expect(inkFromPhoto(photo(50, 50, (x) => (x % 2 ? [200, 200, 200] : [190, 190, 190])), 50, 50)).toBeNull();
    expect(inkFromPhoto(photo(60, 60, (x, y) => ((x + y) % 4 < 2 ? [10, 10, 10] : [250, 250, 250])), 60, 60)).toBeNull();
  });
});

describe("smoothPath", () => {
  it("draws a dot, a line and curves through the midpoints", () => {
    expect(smoothPath([])).toBe("");
    expect(smoothPath([{ x: 1, y: 2 }])).toBe("M1 2L1.01 2");
    expect(smoothPath([{ x: 0, y: 0 }, { x: 10, y: 0 }])).toBe("M0 0L10 0");
    expect(smoothPath([{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 0 }])).toBe("M0 0Q10 10 15 5L20 0");
  });
});

describe("kept signature", () => {
  const png = "data:image/png;base64,iVBORw0KGgo=";

  it("reads back a drawn or photographed signature", () => {
    const strokes = [[{ x: 0.1, y: 0.2 }, { x: 0.3, y: 0.25 }], [{ x: 0.5, y: 0.1 }]];
    expect(readKeptSignature({ kind: "draw", strokes })).toEqual({ kind: "draw", strokes });
    expect(readKeptSignature({ kind: "photo", image: png, width: 800, height: 240 })).toEqual({ kind: "photo", image: png, width: 800, height: 240 });
  });

  it("drops anything broken or out of bounds", () => {
    for (const raw of [
      null,
      "firma",
      { kind: "draw", strokes: [] },
      { kind: "draw", strokes: [[]] },
      { kind: "draw", strokes: [[{ x: 0.1, y: "0.2" }]] },
      { kind: "draw", strokes: [[{ x: 0.1, y: Number.NaN }]] },
      { kind: "draw", strokes: [[{ x: 50, y: 0.2 }]] },
      { kind: "draw", strokes: [Array.from({ length: 50_001 }, () => ({ x: 0.1, y: 0.1 }))] },
      { kind: "photo", image: "data:image/jpeg;base64,AAAA", width: 800, height: 240 },
      { kind: "photo", image: png, width: 0, height: 240 },
      { kind: "photo", image: png, width: 1601, height: 240 },
      { kind: "photo", image: png, width: 80.5, height: 240 },
      { kind: "photo", image: `data:image/png;base64,${"A".repeat(3_000_000)}`, width: 800, height: 240 },
      { kind: "stamp", image: png, width: 800, height: 240 },
    ]) {
      expect(readKeptSignature(raw)).toBeNull();
    }
  });
});
