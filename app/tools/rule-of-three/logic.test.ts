import { describe, expect, it } from "vitest";
import { resultDigits, ruleOfThree, showNumber, working } from "./logic";

describe("ruleOfThree", () => {
  it("scales in the same direction when it is direct", () => {
    expect(ruleOfThree("direct", 3, 12, 5)).toBe(20);
    expect(ruleOfThree("direct", 4, 250, 6)).toBe(375);
  });

  it("scales the other way when it is inverse", () => {
    expect(ruleOfThree("inverse", 3, 12, 5)).toBeCloseTo(7.2);
    expect(ruleOfThree("inverse", 4, 6, 8)).toBe(3);
  });

  it("has no answer when it would divide by zero", () => {
    expect(ruleOfThree("direct", 0, 12, 5)).toBeNull();
    expect(ruleOfThree("inverse", 3, 12, 0)).toBeNull();
    expect(ruleOfThree("direct", 3, 12, 0)).toBe(0);
    expect(ruleOfThree("inverse", 0, 12, 5)).toBe(0);
  });

  it("waits until every value is filled in", () => {
    expect(ruleOfThree("direct", null, 12, 5)).toBeNull();
    expect(ruleOfThree("direct", 3, null, 5)).toBeNull();
    expect(ruleOfThree("inverse", 3, 12, null)).toBeNull();
  });

  it("works with decimals and negative numbers", () => {
    expect(ruleOfThree("direct", 2.5, 10, 0.5)).toBe(2);
    expect(ruleOfThree("direct", -3, 12, 5)).toBe(-20);
    expect(ruleOfThree("inverse", -2, -6, 3)).toBe(4);
  });
});

describe("working", () => {
  const plain = (value: number) => showNumber(value, "en-US", 10);

  it("writes the operation in the order it is done", () => {
    expect(working("direct", 3, 12, 5, plain)).toBe("x = 12 × 5 ÷ 3");
    expect(working("inverse", 3, 12, 5, plain)).toBe("x = 3 × 12 ÷ 5");
  });

  it("puts negative factors in parentheses", () => {
    expect(working("direct", -3, -12, -5, plain)).toBe("x = −12 × (−5) ÷ (−3)");
  });

  it("uses the decimal mark of the locale", () => {
    expect(working("direct", 1.5, 2, 3, (value) => showNumber(value, "es-AR", 10))).toBe("x = 2 × 3 ÷ 1,5");
  });
});

describe("showing the result", () => {
  it("keeps two decimals for ordinary numbers", () => {
    expect(showNumber(7.2, "es-AR", resultDigits(7.2))).toBe("7,2");
    expect(showNumber(10 / 3, "en-US", resultDigits(10 / 3))).toBe("3.33");
    expect(showNumber(1234567.891, "pt-BR", resultDigits(1234567.891))).toBe("1.234.567,89");
  });

  it("keeps small results from turning into zero", () => {
    expect(showNumber(0.004, "en-US", resultDigits(0.004))).toBe("0.004");
    expect(showNumber(1 / 16, "en-US", resultDigits(1 / 16))).toBe("0.0625");
    expect(showNumber(0.5, "en-US", resultDigits(0.5))).toBe("0.5");
  });

  it("uses a true minus sign and never shows minus zero", () => {
    expect(showNumber(-20, "en-US", 2)).toBe("−20");
    expect(showNumber(-0, "en-US", 2)).toBe("0");
    expect(showNumber(-0.001, "en-US", 2)).toBe("0");
  });
});
