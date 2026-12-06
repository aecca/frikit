import { describe, expect, it } from "vitest";
import { checkNit, formatNit, nitCheckDigit } from "./logic";

describe("checkNit", () => {
  it("checks the digit written after the hyphen", () => {
    expect(checkNit("800.197.268-4")).toEqual({ valid: true, formatted: "800.197.268-4", calculated: false });
    expect(checkNit("860324218-1")).toEqual({ valid: true, formatted: "860.324.218-1", calculated: false });
    expect(checkNit("800 197 268 - 4")).toEqual({ valid: true, formatted: "800.197.268-4", calculated: false });
  });

  it("works out the digit when there is no hyphen", () => {
    expect(checkNit("800197268")).toEqual({ valid: true, formatted: "800.197.268-4", calculated: true });
    expect(checkNit("900.123.456")).toEqual({ valid: true, formatted: "900.123.456-8", calculated: true });
  });

  it("keeps a remainder of 0 or 1 as the digit", () => {
    expect(checkNit("79.123.456-0")).toMatchObject({ valid: true, formatted: "79.123.456-0" });
    expect(checkNit("900.500.004-1")).toMatchObject({ valid: true, formatted: "900.500.004-1" });
  });

  it("handles NIT from a single digit up to thirteen", () => {
    expect(checkNit("1")).toEqual({ valid: true, formatted: "1-8", calculated: true });
    expect(checkNit("1012345678-9")).toMatchObject({ valid: true, formatted: "1.012.345.678-9" });
    expect(checkNit("86081512345")).toMatchObject({ valid: true, formatted: "86.081.512.345-1" });
    expect(checkNit("1000000000000")).toMatchObject({ valid: true, formatted: "1.000.000.000.000-7" });
  });

  it("ignores zeros on the left", () => {
    expect(checkNit("0800197268-4")).toMatchObject({ valid: true, formatted: "800.197.268-4" });
  });

  it("explains why a NIT is not valid", () => {
    expect(checkNit("800197268-5")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkNit("680324218-1")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkNit("800197268-45")).toEqual({ valid: false, problem: "format" });
    expect(checkNit("800197268-")).toEqual({ valid: false, problem: "format" });
    expect(checkNit("800-197-268-4")).toEqual({ valid: false, problem: "format" });
    expect(checkNit("80019726A-4")).toEqual({ valid: false, problem: "characters" });
    expect(checkNit("800197268-X")).toEqual({ valid: false, problem: "characters" });
    expect(checkNit("12345678901234")).toEqual({ valid: false, problem: "length" });
    expect(checkNit("0")).toEqual({ valid: false, problem: "length" });
    expect(checkNit("-4")).toEqual({ valid: false, problem: "length" });
  });
});

describe("nitCheckDigit", () => {
  it("catches swapped digits, as in DIAN's own example", () => {
    expect(nitCheckDigit("860324218")).toBe(1);
    expect(nitCheckDigit("680324218")).toBe(7);
    expect(nitCheckDigit("806324218")).toBe(3);
    expect(nitCheckDigit("860234218")).toBe(3);
  });
});

describe("formatNit", () => {
  it("groups the number in thousands", () => {
    expect(formatNit("1", 8)).toBe("1-8");
    expect(formatNit("12345678", 8)).toBe("12.345.678-8");
    expect(formatNit("900123456", 8)).toBe("900.123.456-8");
  });
});
