import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import * as reader from "zxing-wasm/reader";
import { type Bars, code128Bars, code128Values } from "./code128";

const require = createRequire(import.meta.url);

beforeAll(() => {
  const bytes = readFileSync(require.resolve("zxing-wasm/reader/zxing_reader.wasm"));
  reader.prepareZXingModule({ overrides: { wasmBinary: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) } });
});

async function scan(bars: Bars) {
  const scale = 2;
  const quiet = 10;
  const width = (bars.modules + quiet * 2) * scale;
  const height = 60;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [start, span] of bars.bars) {
    for (let y = 0; y < height; y += 1) {
      for (let x = (start + quiet) * scale; x < (start + span + quiet) * scale; x += 1) {
        const index = (y * width + x) * 4;
        data[index] = data[index + 1] = data[index + 2] = 0;
      }
    }
  }
  const found = await reader.readBarcodes({ width, height, data, colorSpace: "srgb" as const }, { formats: ["Code128"] });
  return found.map((result) => result.text);
}

describe("code128Values", () => {
  it("starts in set C, packs two digits per symbol and adds the weighted check", () => {
    expect(code128Values("1234")).toEqual([105, 12, 34, (105 + 12 + 34 * 2) % 103, 106]);
    expect(code128Values("0000")).toEqual([105, 0, 0, 2, 106]);
  });

  it("switches to set B for the last digit of an odd count", () => {
    expect(code128Values("12345")).toEqual([105, 12, 34, 100, 21, (105 + 12 + 34 * 2 + 100 * 3 + 21 * 4) % 103, 106]);
  });

  it("takes digits only", () => {
    expect(() => code128Values("12A4")).toThrow();
    expect(() => code128Values("")).toThrow();
  });
});

describe("code128Bars", () => {
  it("draws eleven modules per symbol and thirteen for the stop", () => {
    const bars = code128Bars("1234");
    expect(bars.modules).toBe(4 * 11 + 13);
    expect(bars.bars).toHaveLength(4 * 3 + 4);
    expect(bars.bars[0]).toEqual([0, 2]);
  });

  it("reads back the 44 digits of an NF-e key and the 49 of an SRI key", async () => {
    for (const key of ["35261141827365000171550010000048211730159485", "1811202601099187364300120010020000073154821037510"]) {
      expect(await scan(code128Bars(key))).toEqual([key]);
    }
  });
});
