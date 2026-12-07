import { describe, expect, it } from "vitest";
import { seededRandomInt } from "~/lib/random";
import {
  extractPalette,
  formatShare,
  isLightColor,
  labToRgb,
  paletteCss,
  rgbToHex,
  rgbToHsl,
  rgbToLab,
  sampleColors,
  sampleSize,
} from "./logic";

type Fill = { color: [number, number, number]; count: number };

function image(fills: Fill[], transparent = 0) {
  const total = fills.reduce((sum, fill) => sum + fill.count, 0) + transparent;
  const rgba = new Uint8ClampedArray(total * 4);
  let at = 0;
  for (const { color, count } of fills) {
    for (let i = 0; i < count; i += 1) {
      rgba.set([...color, 255], at);
      at += 4;
    }
  }
  return rgba;
}

function noisy(center: [number, number, number], count: number, spread: number, seed: number): Fill[] {
  const random = seededRandomInt(seed);
  return Array.from({ length: count }, () => ({
    color: center.map((value) => Math.max(0, Math.min(255, value + random(spread * 2 + 1) - spread))) as [number, number, number],
    count: 1,
  }));
}

const brand: Fill[] = [
  { color: [255, 255, 255], count: 6216 },
  { color: [30, 58, 138], count: 2213 },
  { color: [229, 231, 235], count: 1092 },
  { color: [225, 29, 72], count: 331 },
  { color: [250, 204, 21], count: 148 },
];

describe("color formats", () => {
  it("converts RGB to HEX and HSL", () => {
    expect(rgbToHex(255, 102, 0)).toBe("#FF6600");
    expect(rgbToHsl(255, 0, 0)).toBe("hsl(0, 100%, 50%)");
    expect(isLightColor(245, 245, 245)).toBe(true);
    expect(isLightColor(20, 20, 30)).toBe(false);
  });

  it("round-trips colors through Lab", () => {
    const [l, a, b] = rgbToLab(255, 255, 255);
    expect(l).toBeCloseTo(100, 1);
    expect(a).toBeCloseTo(0, 1);
    expect(b).toBeCloseTo(0, 1);
    const colors: [number, number, number][] = [
      [30, 58, 138],
      [225, 29, 72],
      [250, 204, 21],
      [0, 0, 0],
      [17, 17, 18],
    ];
    for (const color of colors) expect(labToRgb(...rgbToLab(...color))).toEqual(color);
  });

  it("shows small shares with one decimal and never as 0%", () => {
    expect(formatShare(0.6216, "en-US")).toBe("62%");
    expect(formatShare(0.0331, "en-US")).toBe("3.3%");
    expect(formatShare(0.0051, "en-US")).toBe("0.5%");
  });

  it("writes CSS variables in palette order", () => {
    const swatches = extractPalette(sampleColors(image(brand)), 5);
    expect(paletteCss(swatches)).toBe(
      ":root {\n  --color-1: #FFFFFF;\n  --color-2: #1E3A8A;\n  --color-3: #E5E7EB;\n  --color-4: #E11D48;\n  --color-5: #FACC15;\n}",
    );
  });
});

describe("sampling", () => {
  it("reads images up to a megapixel whole and shrinks bigger ones keeping their shape", () => {
    expect(sampleSize(1200, 800)).toEqual({ width: 1200, height: 800 });
    const big = sampleSize(4032, 3024);
    expect(big.width * big.height).toBeLessThanOrEqual(1_000_000);
    expect(big.width / big.height).toBeCloseTo(4 / 3, 2);
  });

  it("ignores transparent pixels", () => {
    const sample = sampleColors(image([{ color: [10, 20, 30], count: 40 }], 60));
    expect(sample.total).toBe(40);
    expect(extractPalette(sample, 5)).toMatchObject([{ hex: "#0A141E", share: 1 }]);
    expect(extractPalette(sampleColors(image([], 30)), 5)).toEqual([]);
  });
});

describe("few colors", () => {
  it("returns the exact colors with their true shares for every count", () => {
    const sample = sampleColors(image(brand));
    for (const count of [5, 6, 8, 10]) {
      const swatches = extractPalette(sample, count);
      expect(swatches.map((swatch) => swatch.hex)).toEqual(["#FFFFFF", "#1E3A8A", "#E5E7EB", "#E11D48", "#FACC15"]);
      expect(swatches.map((swatch) => swatch.share)).toEqual([0.6216, 0.2213, 0.1092, 0.0331, 0.0148]);
    }
  });

  it("folds anti-aliased edge pixels into the nearest real color", () => {
    const edges: Fill[] = Array.from({ length: 60 }, (_, i) => ({ color: [255 - i, 255 - i * 3, 255 - i * 2] as [number, number, number], count: 2 }));
    const swatches = extractPalette(sampleColors(image([...brand, ...edges])), 8);
    expect(swatches.map((swatch) => swatch.hex)).toEqual(["#FFFFFF", "#1E3A8A", "#E5E7EB", "#E11D48", "#FACC15"]);
    expect(swatches.reduce((sum, swatch) => sum + swatch.share, 0)).toBeCloseTo(1, 10);
    expect(Math.min(...swatches.map((swatch) => swatch.share))).toBeGreaterThan(0.01);
  });

  it("drops a stray pixel instead of showing a 0% swatch", () => {
    const swatches = extractPalette(sampleColors(image([...brand, { color: [0, 200, 0], count: 1 }])), 6);
    expect(swatches).toHaveLength(5);
    expect(swatches.some((swatch) => swatch.hex === "#00C800")).toBe(false);
  });

  it("keeps a real color when two flat colors share a cluster", () => {
    const flag: Fill[] = [
      { color: [200, 16, 46], count: 3000 },
      { color: [255, 255, 255], count: 2500 },
      { color: [0, 56, 168], count: 2000 },
      { color: [0, 122, 61], count: 1500 },
      { color: [252, 209, 22], count: 600 },
      { color: [240, 128, 0], count: 400 },
    ];
    const swatches = extractPalette(sampleColors(image(flag)), 5);
    const real = new Set(flag.map((fill) => rgbToHex(...fill.color)));
    expect(swatches).toHaveLength(5);
    for (const swatch of swatches) expect(real.has(swatch.hex)).toBe(true);
    expect(swatches.reduce((sum, swatch) => sum + swatch.share, 0)).toBeCloseTo(1, 10);
  });
});

describe("photos", () => {
  const sky = noisy([90, 150, 215], 120_000, 30, 1);
  const field = noisy([70, 120, 50], 78_000, 30, 2);
  const sun: Fill[] = [{ color: [250, 140, 30], count: 2000 }];
  const photo = sampleColors(image([...sky, ...field, ...sun]));

  it("clusters many colors without exact counting", () => {
    expect(photo.exact).toBe(false);
  });

  it("never returns negligible clusters and keeps a small accent", () => {
    for (const count of [5, 6, 8, 10]) {
      const swatches = extractPalette(photo, count);
      expect(swatches.length).toBeLessThanOrEqual(count);
      expect(Math.min(...swatches.map((swatch) => swatch.share))).toBeGreaterThanOrEqual(0.005);
      expect(swatches.reduce((sum, swatch) => sum + swatch.share, 0)).toBeCloseTo(1, 10);
      expect(swatches.some((swatch) => Math.abs(swatch.r - 250) + Math.abs(swatch.g - 140) + Math.abs(swatch.b - 30) < 20)).toBe(true);
      const shares = swatches.map((swatch) => swatch.share);
      expect(shares).toEqual([...shares].sort((a, b) => b - a));
    }
  });

  it("gives the same palette every time", () => {
    expect(extractPalette(photo, 6)).toEqual(extractPalette(photo, 6));
  });
});
