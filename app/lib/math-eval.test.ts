import { describe, expect, it } from "vitest";
import { evaluateMath, tryEvaluateMath } from "./math-eval";

describe("math-eval safe parser", () => {
  it("evaluates arithmetic, precedence, exponents, factorials, percentages, and implicit multiplication", () => {
    expect(evaluateMath("2 + 3 * 4")).toBe(14);
    expect(evaluateMath("(2 + 3) * 4")).toBe(20);
    expect(evaluateMath("2^3^2")).toBe(512);
    expect(evaluateMath("5!")).toBe(120);
    expect(evaluateMath("200 * 18%")).toBe(36);
    expect(evaluateMath("2x^2 + 3x - 5", { vars: { x: 4 } })).toBe(39);
    expect(evaluateMath("2(3 + 4)")).toBe(14);
  });

  it("supports trig in RAD and DEG modes, logarithms, and rejects invalid syntax safely", () => {
    expect(evaluateMath("sin(pi / 2)")).toBeCloseTo(1, 10);
    expect(evaluateMath("sin(30)", { angleMode: "deg" })).toBeCloseTo(0.5, 10);
    expect(evaluateMath("ln(e^3)")).toBeCloseTo(3, 10);
    expect(evaluateMath("log(1000)")).toBeCloseTo(3, 10);
    expect(evaluateMath("sqrt(144) + cbrt(27)")).toBe(15);
    expect(tryEvaluateMath("2 + * 3")).toBeNull();
    expect(tryEvaluateMath("alert(1)")).toBeNull();
  });
});
