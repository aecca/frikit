import { describe, expect, it } from "vitest";
import { percentChange, percentOf, whatPercent } from "./logic";

describe("percentages", () => {
  it("takes a percent of a number", () => {
    expect(percentOf(15, 200)).toBe(30);
    expect(percentOf(18, 59.9)).toBeCloseTo(10.782);
  });

  it("finds what percent one number is of another", () => {
    expect(whatPercent(30, 200)).toBe(15);
    expect(whatPercent(5, 0)).toBeNull();
  });

  it("measures a change, up or down", () => {
    expect(percentChange(200, 250)).toBe(25);
    expect(percentChange(80, 60)).toBe(-25);
    expect(percentChange(-50, -25)).toBe(50);
    expect(percentChange(0, 10)).toBeNull();
  });
});
