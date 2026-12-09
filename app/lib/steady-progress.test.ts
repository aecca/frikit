import { describe, expect, it } from "vitest";
import { nextStep, steadyFraction } from "./steady-progress";

describe("steadyFraction", () => {
  it("starts at the finished steps", () => {
    expect(steadyFraction(0, 4, 0, 1000)).toBe(0);
    expect(steadyFraction(2, 4, 0, 1000)).toBe(0.5);
  });

  it("keeps moving inside the current step", () => {
    const early = steadyFraction(1, 4, 200, 1000);
    const later = steadyFraction(1, 4, 900, 1000);
    expect(early).toBeGreaterThan(0.25);
    expect(later).toBeGreaterThan(early);
  });

  it("never reaches the next step before it ends", () => {
    expect(steadyFraction(1, 4, 60_000, 1000)).toBeLessThan(0.5);
    expect(steadyFraction(0, 1, 60_000, 10)).toBeLessThan(1);
  });

  it("is full once every step is done and empty without steps", () => {
    expect(steadyFraction(3, 3, 0, 1000)).toBe(1);
    expect(steadyFraction(0, 0, 500, 1000)).toBe(0);
  });
});

describe("nextStep", () => {
  const mark = { key: "a", done: 2, total: 6, at: 1000, step: 500 };

  it("learns the time per step from the last update", () => {
    expect(nextStep(mark, 3, 1800)).toBe(800);
    expect(nextStep(mark, 4, 1800)).toBe(400);
  });

  it("keeps the estimate when nothing finished", () => {
    expect(nextStep(mark, 2, 5000)).toBe(500);
    expect(nextStep(mark, 0, 5000)).toBe(500);
  });
});
