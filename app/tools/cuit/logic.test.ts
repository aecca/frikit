import { describe, expect, it } from "vitest";
import { checkCuit, cuitCheckDigit } from "./logic";

const digits = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

describe("checkCuit", () => {
  it("accepts company CUITs from ARCA's public register", () => {
    expect(checkCuit("30-50001091-2")).toEqual({ valid: true, formatted: "30-50001091-2", kind: "entity" });
    expect(checkCuit("33508358259")).toEqual({ valid: true, formatted: "33-50835825-9", kind: "entity" });
    expect(checkCuit("34500045339")).toEqual({ valid: true, formatted: "34-50004533-9", kind: "entity" });
  });

  it("marks every prefix for people as a person", () => {
    expect(checkCuit("20123456786")).toEqual({ valid: true, formatted: "20-12345678-6", kind: "person" });
    expect(checkCuit("23-12345678-5")).toMatchObject({ valid: true, kind: "person" });
    expect(checkCuit("24-12345678-1")).toMatchObject({ valid: true, kind: "person" });
    expect(checkCuit("27-12345678-0")).toMatchObject({ valid: true, kind: "person" });
  });

  it("accepts spaces, dots, dashes and slashes around the digits", () => {
    expect(checkCuit(" 20 12345678 6 ")).toMatchObject({ valid: true, formatted: "20-12345678-6" });
    expect(checkCuit("20.12345678.6")).toMatchObject({ valid: true, formatted: "20-12345678-6" });
    expect(checkCuit("20/12345678/6")).toMatchObject({ valid: true, formatted: "20-12345678-6" });
  });

  it("uses 23 for a person when 20 or 27 would need a check digit of 10", () => {
    expect(cuitCheckDigit("2031415934")).toBeNull();
    expect(checkCuit("23-31415934-9")).toMatchObject({ valid: true, kind: "person" });
    expect(cuitCheckDigit("2731415928")).toBeNull();
    expect(checkCuit("23-31415928-4")).toMatchObject({ valid: true, kind: "person" });
    for (const digit of digits) {
      expect(checkCuit(`20-31415934-${digit}`)).toEqual({ valid: false, problem: "checkDigit" });
      expect(checkCuit(`27-31415928-${digit}`)).toEqual({ valid: false, problem: "checkDigit" });
    }
  });

  it("uses 33 for a company when 30 would need a check digit of 10", () => {
    expect(cuitCheckDigit("3050835825")).toBeNull();
    expect(cuitCheckDigit("3350835825")).toBe(9);
    for (const digit of digits) {
      expect(checkCuit(`30-50835825-${digit}`)).toEqual({ valid: false, problem: "checkDigit" });
    }
  });

  it("turns a check digit of 11 into 0", () => {
    expect(cuitCheckDigit("2712345678")).toBe(0);
  });

  it("explains why a CUIT is not valid", () => {
    expect(checkCuit("20-12345678-7")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkCuit("20-1234567-6")).toEqual({ valid: false, problem: "length" });
    expect(checkCuit("20-123456789-6")).toEqual({ valid: false, problem: "length" });
    expect(checkCuit("21-12345678-6")).toEqual({ valid: false, problem: "prefix" });
    expect(checkCuit("2012345678A")).toEqual({ valid: false, problem: "characters" });
  });

  it("leaves out ARCA's generic country codes, which are not CUITs of a taxpayer", () => {
    expect(checkCuit("50000003015")).toEqual({ valid: false, problem: "prefix" });
    expect(checkCuit("55000003017")).toEqual({ valid: false, problem: "prefix" });
  });
});
