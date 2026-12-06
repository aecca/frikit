import { describe, expect, it } from "vitest";
import { formatNumber, parseNumber } from "./numbers";

describe("parseNumber", () => {
  it("reads numbers written with a decimal comma", () => {
    expect(parseNumber("1,5", "es-AR")).toBe(1.5);
    expect(parseNumber("1.234", "es-AR")).toBe(1234);
    expect(parseNumber("1.234,56", "es-AR")).toBe(1234.56);
    expect(parseNumber("1.234.567", "pt-BR")).toBe(1234567);
    expect(parseNumber("1.5", "es-AR")).toBe(1.5);
  });

  it("reads numbers written with a decimal point", () => {
    expect(parseNumber("1.234", "es-419")).toBe(1.234);
    expect(parseNumber("1,234", "es-419")).toBe(1234);
    expect(parseNumber("1,234.5", "en-US")).toBe(1234.5);
    expect(parseNumber("1,5", "en-US")).toBe(1.5);
    expect(parseNumber("0,125", "en-US")).toBe(0.125);
  });

  it("handles signs, spaces and junk", () => {
    expect(parseNumber(" -12 ", "en-US")).toBe(-12);
    expect(parseNumber("+3", "en-US")).toBe(3);
    expect(parseNumber("1 000", "es-AR")).toBe(1000);
    expect(parseNumber(".5", "en-US")).toBe(0.5);
    expect(parseNumber("", "en-US")).toBeNull();
    expect(parseNumber("abc", "en-US")).toBeNull();
    expect(parseNumber("1-2", "en-US")).toBeNull();
  });
});

describe("formatNumber", () => {
  it("rounds to the requested decimals", () => {
    expect(formatNumber(1234.5678, "en-US")).toBe("1,234.57");
    expect(formatNumber(2, "es-AR")).toBe("2");
  });
});
