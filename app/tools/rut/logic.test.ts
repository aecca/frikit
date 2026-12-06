import { describe, expect, it } from "vitest";
import { checkRut, formatRut, rutCheckDigit } from "./logic";

function siiCheckDigit(body: number) {
  let position = 0;
  let total = 1;
  for (let rest = body; rest > 0; rest = Math.floor(rest / 10)) {
    total = (total + (rest % 10) * (9 - (position++ % 6))) % 11;
  }
  return total ? String(total - 1) : "K";
}

describe("checkRut", () => {
  it("accepts a RUT with or without dots and hyphen", () => {
    expect(checkRut("12.345.678-5")).toEqual({ valid: true, formatted: "12.345.678-5" });
    expect(checkRut("12345678-5")).toEqual({ valid: true, formatted: "12.345.678-5" });
    expect(checkRut("123456785")).toEqual({ valid: true, formatted: "12.345.678-5" });
    expect(checkRut(" 12 345 678 - 5 ")).toEqual({ valid: true, formatted: "12.345.678-5" });
    expect(checkRut("12.345.678-5.")).toEqual({ valid: true, formatted: "12.345.678-5" });
  });

  it("accepts K in either case and writes it in capitals", () => {
    expect(checkRut("18.765.436-K")).toEqual({ valid: true, formatted: "18.765.436-K" });
    expect(checkRut("18765436k")).toEqual({ valid: true, formatted: "18.765.436-K" });
  });

  it("accepts short and long numbers", () => {
    expect(checkRut("1-9")).toEqual({ valid: true, formatted: "1-9" });
    expect(checkRut("999999K")).toEqual({ valid: true, formatted: "999.999-K" });
    expect(checkRut("7654321-6")).toEqual({ valid: true, formatted: "7.654.321-6" });
    expect(checkRut("100123456-7")).toEqual({ valid: true, formatted: "100.123.456-7" });
  });

  it("ignores zeros on the left", () => {
    expect(checkRut("012.345.678-5")).toEqual({ valid: true, formatted: "12.345.678-5" });
  });

  it("explains why a RUT is not valid", () => {
    expect(checkRut("12.345.678-4")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkRut("18.765.436-0")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkRut("12.345.678-X")).toEqual({ valid: false, problem: "characters" });
    expect(checkRut("1234567-85")).toEqual({ valid: false, problem: "format" });
    expect(checkRut("12.345.678-")).toEqual({ valid: false, problem: "format" });
    expect(checkRut("12-345-678-5")).toEqual({ valid: false, problem: "format" });
    expect(checkRut("12.34K.678-5")).toEqual({ valid: false, problem: "format" });
    expect(checkRut("1.234.567.890-1")).toEqual({ valid: false, problem: "length" });
    expect(checkRut("K")).toEqual({ valid: false, problem: "length" });
    expect(checkRut("0-0")).toEqual({ valid: false, problem: "length" });
  });
});

describe("rutCheckDigit", () => {
  it("turns 11 into 0 and 10 into K", () => {
    expect(rutCheckDigit("21987658")).toBe("0");
    expect(rutCheckDigit("18765436")).toBe("K");
    expect(rutCheckDigit("12345678")).toBe("5");
  });

  it("matches the formula the SII uses in its own lookup", () => {
    for (let body = 1; body < 300_000_000; body += 7_919) {
      expect(rutCheckDigit(String(body))).toBe(siiCheckDigit(body));
    }
  });
});

describe("formatRut", () => {
  it("groups the number in thousands", () => {
    expect(formatRut("1", "9")).toBe("1-9");
    expect(formatRut("123456", "0")).toBe("123.456-0");
    expect(formatRut("1234567", "4")).toBe("1.234.567-4");
  });
});
