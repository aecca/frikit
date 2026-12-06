import { describe, expect, it } from "vitest";
import { fitLevel, limitBytes, overLimit, savedPercent, sizeAt, totals } from "./logic";

const bytes = (length: number) => ({ length });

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

describe("limitBytes", () => {
  it("reads KB and MB the way the home page plan does", () => {
    expect(limitBytes(2, "MB")).toBe(2_000_000);
    expect(limitBytes(1.5, "MB")).toBe(1_500_000);
    expect(limitBytes(500, "KB")).toBe(500_000);
  });

  it("has no limit without a positive number", () => {
    expect(limitBytes(null, "MB")).toBeNull();
    expect(limitBytes(0, "KB")).toBeNull();
    expect(limitBytes(-1, "KB")).toBeNull();
  });
});

describe("sizeAt", () => {
  it("is unknown until that level ran, and the original size when it could not shrink", () => {
    const file = { before: 900, results: { recommended: null, strong: bytes(300) } };
    expect(sizeAt(file, "recommended")).toBe(900);
    expect(sizeAt(file, "strong")).toBe(300);
    expect(sizeAt({ before: 900, results: {} }, "strong")).toBeUndefined();
  });
});

describe("fitLevel", () => {
  it("keeps the lightest level while it fits or has not run yet", () => {
    expect(fitLevel([{ before: 5000, results: {} }], 2000)).toBe("recommended");
    expect(fitLevel([{ before: 5000, results: { recommended: bytes(1800) } }], 2000)).toBe("recommended");
    expect(fitLevel([{ before: 1500, results: { recommended: null } }], 2000)).toBe("recommended");
  });

  it("moves to the strongest level when the lightest one is over the limit", () => {
    expect(fitLevel([{ before: 5000, results: { recommended: bytes(2600) } }], 2000)).toBe("strong");
    expect(fitLevel([{ before: 5000, results: { recommended: null } }], 2000)).toBe("strong");
  });

  it("uses one level for the whole batch: the lightest one where every file fits", () => {
    const files = [
      { before: 5000, results: { recommended: bytes(1500), strong: bytes(900) } },
      { before: 8000, results: { recommended: bytes(2500), strong: bytes(1900) } },
    ];
    expect(fitLevel(files, 2000)).toBe("strong");
    expect(fitLevel(files, 3000)).toBe("recommended");
  });

  it("stays on the strongest level when no level gets under the limit", () => {
    expect(fitLevel([{ before: 9000, results: { recommended: bytes(4000), strong: bytes(3000) } }], 2000)).toBe("strong");
  });
});

describe("overLimit", () => {
  it("counts the files above the limit at a level, leaving out the ones still running", () => {
    const files = [
      { before: 5000, results: { strong: bytes(2500) } },
      { before: 1000, results: { strong: null } },
      { before: 8000, results: {} },
    ];
    expect(overLimit(files, "strong", 2000)).toBe(1);
    expect(overLimit(files, "recommended", 2000)).toBe(0);
  });
});
