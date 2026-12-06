import { describe, expect, it } from "vitest";
import { computeDescriptiveStats, computeLinearRegression, parseNumberSeries, parsePairs } from "./logic";

describe("stats-calculator logic", () => {
  it("computes mean, median, mode, quartiles, std dev, and histogram bins", () => {
    const nums = parseNumberSeries("12, 15, 18, 18, 22, 25, 30, 40");
    const stats = computeDescriptiveStats(nums)!;
    expect(stats.count).toBe(8);
    expect(stats.mean).toBeCloseTo(22.5, 4);
    expect(stats.median).toBeCloseTo(20, 4);
    expect(stats.modes).toEqual([18]);
    expect(stats.min).toBe(12);
    expect(stats.max).toBe(40);
    expect(stats.stdSample).toBeGreaterThan(8);
    expect(stats.bins.reduce((s, b) => s + b.count, 0)).toBe(8);
  });

  it("fits ordinary least-squares linear regression and Pearson r / R²", () => {
    const pairs = parsePairs("1, 3\n2, 5\n3, 7\n4, 9\n5, 11");
    const reg = computeLinearRegression(pairs)!;
    expect(reg.slope).toBeCloseTo(2, 8);
    expect(reg.intercept).toBeCloseTo(1, 8);
    expect(reg.r).toBeCloseTo(1, 8);
    expect(reg.r2).toBeCloseTo(1, 8);
  });
});
