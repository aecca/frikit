import { describe, expect, it } from "vitest";
import { fitWithin, formatOfType, isHeifHeader, scaleSteps } from "./image";

describe("fitWithin", () => {
  it("shrinks to fit and never enlarges", () => {
    expect(fitWithin(4000, 3000, 1000, 1000)).toEqual({ width: 1000, height: 750 });
    expect(fitWithin(800, 600, 1000, 1000)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(3000, 6000, 1000, 1500)).toEqual({ width: 750, height: 1500 });
  });
});

describe("formatOfType", () => {
  it("knows the formats a browser can write", () => {
    expect(formatOfType("image/jpeg")).toBe("jpeg");
    expect(formatOfType("image/webp")).toBe("webp");
    expect(formatOfType("image/gif")).toBeUndefined();
  });
});

describe("scaleSteps", () => {
  it("halves big reductions before the last step", () => {
    expect(scaleSteps({ width: 4032, height: 3024 }, { width: 400, height: 300 })).toEqual([
      { width: 2016, height: 1512 },
      { width: 1008, height: 756 },
      { width: 504, height: 378 },
      { width: 400, height: 300 },
    ]);
  });

  it("goes straight to the size when it is at most half or larger", () => {
    expect(scaleSteps({ width: 1000, height: 1000 }, { width: 500, height: 500 })).toEqual([{ width: 500, height: 500 }]);
    expect(scaleSteps({ width: 100, height: 100 }, { width: 300, height: 300 })).toEqual([{ width: 300, height: 300 }]);
  });

  it("halves each side on its own when stretching", () => {
    expect(scaleSteps({ width: 4000, height: 1000 }, { width: 500, height: 800 })).toEqual([
      { width: 2000, height: 1000 },
      { width: 1000, height: 1000 },
      { width: 500, height: 800 },
    ]);
  });
});

function ftyp(major: string, ...compatible: string[]) {
  const brands = [major, "\0\0\0\0", ...compatible].join("");
  const size = 8 + brands.length;
  return new Uint8Array([0, 0, 0, size, ..."ftyp", ...brands].map((part) => (typeof part === "number" ? part : part.charCodeAt(0))));
}

describe("isHeifHeader", () => {
  it("spots iPhone photos and other HEIF files", () => {
    expect(isHeifHeader(ftyp("heic", "mif1", "heic"))).toBe(true);
    expect(isHeifHeader(ftyp("mif1", "heic"))).toBe(true);
    expect(isHeifHeader(ftyp("msf1", "hevc"))).toBe(true);
    expect(isHeifHeader(ftyp("mif1", "miaf"))).toBe(true);
  });

  it("leaves AVIF, video and anything else alone", () => {
    expect(isHeifHeader(ftyp("avif", "mif1", "miaf"))).toBe(false);
    expect(isHeifHeader(ftyp("mif1", "avif"))).toBe(false);
    expect(isHeifHeader(ftyp("isom", "mp41"))).toBe(false);
    expect(isHeifHeader(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1]))).toBe(false);
    expect(isHeifHeader(new Uint8Array(8))).toBe(false);
  });
});
