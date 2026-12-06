import { describe, expect, it } from "vitest";
import { compressedName, savedPercent, totals } from "./logic";

describe("compressedName", () => {
  it("keeps the name and adds a suffix in each language", () => {
    expect(compressedName("Informe final.pdf", "es")).toBe("Informe final-comprimido.pdf");
    expect(compressedName("relatório.PDF", "pt")).toBe("relatório-comprimido.pdf");
    expect(compressedName("report", "en")).toBe("report-compressed.pdf");
  });
});

describe("savedPercent", () => {
  it("rounds down so a big saving never reads as 100 %", () => {
    expect(savedPercent(1000, 4)).toBe(99);
    expect(savedPercent(1000, 500)).toBe(50);
    expect(savedPercent(1000, 1000)).toBe(0);
    expect(savedPercent(0, 0)).toBe(0);
  });
});

describe("totals", () => {
  it("counts files that could not be reduced at their original size", () => {
    expect(totals([{ before: 1000, after: 200 }, { before: 500, after: null }])).toEqual({ before: 1500, after: 700 });
    expect(totals([])).toEqual({ before: 0, after: 0 });
  });
});
