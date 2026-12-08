import { describe, expect, it } from "vitest";
import { type AngleMode, calculate, evaluateMath, tryEvaluateMath } from "./math-eval";

const deg = { angleMode: "deg" as AngleMode };

function value(expression: string, options = {}) {
  return calculate(expression, options).value;
}

function problem(expression: string, options = {}) {
  return calculate(expression, options).problem;
}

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

  it("keeps returning plain numbers for math errors so graphs can leave gaps", () => {
    expect(evaluateMath("1/x", { vars: { x: 0 } })).toBe(Number.POSITIVE_INFINITY);
    expect(evaluateMath("ln(x)", { vars: { x: -1 } })).toBeNaN();
    expect(tryEvaluateMath("1/x", { vars: { x: 0 } })).toBeNull();
    expect(() => evaluateMath("1/x +", { vars: { x: 0 } })).toThrow();
  });
});

describe("scientific calculation", () => {
  it("follows precedence and signs", () => {
    expect(value("2+3×4")).toBe(14);
    expect(value("2−3−4")).toBe(-5);
    expect(value("−2²")).toBe(-4);
    expect(value("(−2)²")).toBe(4);
    expect(value("2^−1")).toBe(0.5);
    expect(value("2×−3")).toBe(-6);
    expect(value("8÷2÷2")).toBe(2);
    expect(value("−−3")).toBe(3);
    expect(value("6÷2(1+2)")).toBe(9);
  });

  it("multiplies implicitly", () => {
    expect(value("2π")).toBe(2 * Math.PI);
    expect(value("3(4+5)")).toBe(27);
    expect(value("(1+2)(3+4)")).toBe(21);
    expect(value("2sin(30)", deg)).toBe(1);
    expect(value("2e")).toBe(2 * Math.E);
    expect(problem("2 3")).toBe("syntax");
  });

  it("keeps decimals clean", () => {
    expect(value("0.1+0.2")).toBe(0.3);
    expect(value("0.1+0.2−0.3")).toBe(0);
    expect(value("1÷3×3")).toBe(1);
    expect(value("1.1²")).toBe(1.21);
    expect(value("√2²−2")).toBe(0);
    expect(value("e^(ln(5))")).toBe(5);
    expect(value("π−3.14159265359")).toBeCloseTo(-2.07e-13, 15);
  });

  it("gives exact trigonometry in degrees and radians", () => {
    expect(value("sin(30)", deg)).toBe(0.5);
    expect(value("cos(90)", deg)).toBe(0);
    expect(value("tan(45)", deg)).toBe(1);
    expect(value("sin(180)", deg)).toBe(0);
    expect(value("cos(60)", deg)).toBe(0.5);
    expect(value("sin(−90)", deg)).toBe(-1);
    expect(value("sin(390)", deg)).toBe(0.5);
    expect(value("sin⁻¹(0.5)", deg)).toBe(30);
    expect(value("cos⁻¹(0)", deg)).toBe(90);
    expect(value("tan⁻¹(1)", deg)).toBe(45);
    expect(value("sin⁻¹(sin(30)×2)", deg)).toBe(90);
    expect(value("sin(π)")).toBe(0);
    expect(value("cos(π÷2)")).toBe(0);
    expect(value("cos(π)")).toBe(-1);
    expect(value("tan(π÷4)")).toBe(1);
    expect(value("sin(π÷6)")).toBe(0.5);
    expect(value("sin⁻¹(1)")).toBe(Math.PI / 2);
    expect(problem("tan(90)", deg)).toBe("domain");
    expect(problem("tan(π÷2)")).toBe("domain");
    expect(value("sinh⁻¹(0)")).toBe(0);
    expect(value("cosh(0)")).toBe(1);
    expect(value("tanh⁻¹(0.5)")).toBeCloseTo(0.549306144334, 12);
  });

  it("names each kind of problem", () => {
    expect(problem("1÷0")).toBe("divide");
    expect(problem("0⁻¹")).toBe("divide");
    expect(problem("5 mod 0")).toBe("divide");
    expect(problem("0^−1")).toBe("divide");
    expect(problem("√(−4)")).toBe("domain");
    expect(problem("ln(0)")).toBe("domain");
    expect(problem("log(−1)")).toBe("domain");
    expect(problem("sin⁻¹(2)")).toBe("domain");
    expect(problem("(−1)!")).toBe("domain");
    expect(problem("2.5!")).toBe("domain");
    expect(problem("171!")).toBe("overflow");
    expect(problem("10^400")).toBe("overflow");
    expect(problem("e^1000")).toBe("overflow");
    expect(problem("2+")).toBe("syntax");
    expect(problem("(")).toBe("syntax");
    expect(problem("sin()")).toBe("syntax");
    expect(problem(")")).toBe("syntax");
    expect(problem("2..3")).toBe("syntax");
    expect(problem("")).toBe("syntax");
    expect(problem("(".repeat(100) + "1")).toBe("syntax");
  });

  it("closes open parentheses at the end", () => {
    expect(value("sin(30", deg)).toBe(0.5);
    expect(value("2×(3+4")).toBe(14);
    expect(value("√(16")).toBe(4);
  });

  it("evaluates powers, roots and factorials", () => {
    expect(value("0!")).toBe(1);
    expect(value("5!")).toBe(120);
    expect(value("170!")).toBeCloseTo(7.257415615307994e306, -295);
    expect(value("2³")).toBe(8);
    expect(value("4⁻¹")).toBe(0.25);
    expect(value("2^10")).toBe(1024);
    expect(value("10^(−2)")).toBe(0.01);
    expect(value("3ʸ√(8)")).toBe(2);
    expect(value("3ʸ√(−27)")).toBe(-3);
    expect(value("4ʸ√(16)")).toBe(2);
    expect(problem("2ʸ√(−4)")).toBe("domain");
    expect(value("∛(−27)")).toBe(-3);
    expect(value("(−8)^(1÷3)")).toBe(-2);
    expect(value("(−8)^(2÷3)")).toBe(4);
    expect(problem("(−2)^0.5")).toBe("domain");
  });

  it("computes combinations, permutations and remainders", () => {
    expect(value("5C2")).toBe(10);
    expect(value("5P2")).toBe(20);
    expect(value("10C0")).toBe(1);
    expect(value("52C5")).toBe(2598960);
    expect(value("3C5")).toBe(0);
    expect(value("2×5C2")).toBe(20);
    expect(value("5C2+1")).toBe(11);
    expect(problem("5.5C2")).toBe("domain");
    expect(problem("−5C2")).toBe("domain");
    expect(problem("100000C50000")).toBe("overflow");
    expect(value("7 mod 3")).toBe(1);
    expect(value("−7 mod 3")).toBe(2);
    expect(value("7.5 mod 2")).toBe(1.5);
    expect(value("0.3 mod 0.1")).toBe(0);
  });

  it("treats percent like a pocket calculator", () => {
    expect(value("200+10%")).toBe(220);
    expect(value("200−10%")).toBe(180);
    expect(value("200×10%")).toBe(20);
    expect(value("200÷10%")).toBe(2000);
    expect(value("10%")).toBe(0.1);
    expect(value("50+10%+10%")).toBe(60.5);
    expect(value("200+(10%)")).toBe(200.1);
  });

  it("reads Ans, exponents, names and both decimal marks", () => {
    expect(value("Ans×2", { ans: 21 })).toBe(42);
    expect(value("2Ans", { ans: 3 })).toBe(6);
    expect(problem("Ans")).toBe("syntax");
    expect(value("1,5+1,5", { decimal: "," })).toBe(3);
    expect(value("max(1,5;2)", { decimal: "," })).toBe(2);
    expect(value("1.5+1", { decimal: "," })).toBe(2.5);
    expect(problem("1,5")).toBe("syntax");
    expect(value("2E3")).toBe(2000);
    expect(value("1,5E−3", { decimal: "," })).toBe(0.0015);
    expect(problem("2E")).toBe("syntax");
    expect(value("SIN(30)", deg)).toBe(0.5);
    expect(value("sen(30)", deg)).toBe(0.5);
    expect(value("log10(100)")).toBe(2);
    expect(value("log2(8)")).toBe(3);
    expect(value("log 100")).toBe(2);
    expect(value("√16")).toBe(4);
    expect(value("√16+9")).toBe(13);
  });
});
