import { describe, expect, it } from "vitest";
import { definiteIntegral, findRoots, numericalDerivative, sampleFunction } from "./logic";

describe("math-grapher calculus & plotting logic", () => {
  it("samples functions, detects roots, and splits vertical asymptotes", () => {
    const quad = sampleFunction("x^2 - 4", -5, 5, -10, 10, "rad");
    expect(quad.valid).toBe(true);
    expect(quad.segments.length).toBe(1);
    const roots = findRoots("x^2 - 4", -5, 5, "rad");
    expect(roots).toEqual([-2, 2]);

    const asym = sampleFunction("1/x", -5, 5, -10, 10, "rad");
    expect(asym.valid).toBe(true);
    expect(asym.segments.length).toBeGreaterThanOrEqual(2);
  });

  it("computes accurate numerical derivatives and definite integrals via Simpson's rule", () => {
    expect(numericalDerivative("x^3", 2, "rad")).toBeCloseTo(12, 4);
    expect(numericalDerivative("sin(x)", 0, "rad")).toBeCloseTo(1, 5);
    // \int_0^3 x^2 dx = 9
    expect(definiteIntegral("x^2", 0, 3, "rad")).toBeCloseTo(9, 5);
    // \int_0^pi sin(x) dx = 2
    expect(definiteIntegral("sin(x)", 0, Math.PI, "rad")).toBeCloseTo(2, 5);
  });
});
