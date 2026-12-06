import { describe, expect, it } from "vitest";
import { checkCi, ciCheckDigit, formatCi } from "./logic";

describe("checkCi", () => {
  it("accepts the usual written forms of a cédula", () => {
    expect(checkCi("1.234.567-2")).toEqual({ valid: true, formatted: "1.234.567-2" });
    expect(checkCi("1234567-2")).toEqual({ valid: true, formatted: "1.234.567-2" });
    expect(checkCi("12345672")).toEqual({ valid: true, formatted: "1.234.567-2" });
    expect(checkCi(" 1 234 567 2 ")).toEqual({ valid: true, formatted: "1.234.567-2" });
    expect(checkCi("4.567.890-5")).toEqual({ valid: true, formatted: "4.567.890-5" });
  });

  it("accepts older cédulas with fewer digits, with or without leading zeros", () => {
    expect(checkCi("123.456-1")).toEqual({ valid: true, formatted: "123.456-1" });
    expect(checkCi("0.123.456-1")).toEqual({ valid: true, formatted: "123.456-1" });
    expect(checkCi("999999-7")).toEqual({ valid: true, formatted: "999.999-7" });
  });

  it("explains why a cédula is not valid", () => {
    expect(checkCi("1.234.567-3")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkCi("1.234.576-2")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkCi("12.345.678-9")).toEqual({ valid: false, problem: "length" });
    expect(checkCi("0-0")).toEqual({ valid: false, problem: "length" });
    expect(checkCi("2")).toEqual({ valid: false, problem: "length" });
    expect(checkCi(".-")).toEqual({ valid: false, problem: "length" });
    expect(checkCi("1.234.567-K")).toEqual({ valid: false, problem: "characters" });
    expect(checkCi("CI 1.234.567-2")).toEqual({ valid: false, problem: "characters" });
  });

  it("expects only the check digit after the hyphen", () => {
    expect(checkCi("1.234.56-72")).toEqual({ valid: false, problem: "format" });
    expect(checkCi("1-234-567-2")).toEqual({ valid: false, problem: "format" });
    expect(checkCi("1.234.567-")).toEqual({ valid: false, problem: "format" });
  });

  it("weighs the seven digits 2, 9, 8, 7, 6, 3, 4 and turns 10 into 0", () => {
    expect(ciCheckDigit("1234567")).toBe(2);
    expect(ciCheckDigit("123456")).toBe(1);
    expect(ciCheckDigit("1000002")).toBe(0);
    expect(checkCi("1.000.002-0")).toEqual({ valid: true, formatted: "1.000.002-0" });
  });

  it("writes the number with dots and a hyphen", () => {
    expect(formatCi("6543210", 5)).toBe("6.543.210-5");
    expect(formatCi("1", 6)).toBe("1-6");
  });
});
