import { describe, expect, it } from "vitest";
import { parseNumber } from "~/lib/numbers";
import { convert, examples, formatValue, magnitudes, temperatureFormula, units, unitsOf } from "./logic";

describe("units", () => {
  it("puts every unit in exactly one magnitude", () => {
    const listed = magnitudes.flatMap((magnitude) => unitsOf(magnitude));
    expect(listed.sort()).toEqual(Object.keys(units).sort());
  });

  it("starts each magnitude with a pair of its own units", () => {
    for (const magnitude of magnitudes) {
      const { from, to, value } = examples[magnitude];
      expect(unitsOf(magnitude)).toContain(from);
      expect(unitsOf(magnitude)).toContain(to);
      expect(from).not.toBe(to);
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});

describe("convert", () => {
  it("comes back to the same value between any two units", () => {
    for (const magnitude of magnitudes) {
      for (const from of unitsOf(magnitude)) {
        for (const to of unitsOf(magnitude)) {
          for (const value of [1, 37.5, -12, 1234.5678]) {
            const back = convert(convert(value, from, to), to, from);
            expect(Math.abs(back - value)).toBeLessThan(1e-9 * Math.max(1, Math.abs(value)));
          }
        }
      }
    }
  });

  it("uses the exact definitions", () => {
    expect(convert(1, "in", "cm")).toBeCloseTo(2.54, 12);
    expect(convert(1, "ft", "in")).toBeCloseTo(12, 12);
    expect(convert(1, "mi", "ft")).toBeCloseTo(5280, 9);
    expect(convert(1, "mi", "km")).toBeCloseTo(1.609344, 12);
    expect(convert(1, "lb", "kg")).toBe(0.45359237);
    expect(convert(1, "lb", "oz")).toBeCloseTo(16, 12);
    expect(convert(1, "gal", "l")).toBe(3.785411784);
    expect(convert(1, "gal", "floz")).toBeCloseTo(128, 12);
    expect(convert(1, "acre", "ft2")).toBeCloseTo(43560, 9);
    expect(convert(1, "km2", "ha")).toBe(100);
    expect(convert(1, "kn", "kmh")).toBeCloseTo(1.852, 12);
    expect(convert(1, "mph", "kmh")).toBeCloseTo(1.609344, 12);
  });

  it("shifts temperatures, not only scales them", () => {
    expect(convert(0, "c", "f")).toBe(32);
    expect(convert(100, "c", "f")).toBe(212);
    expect(convert(-40, "c", "f")).toBe(-40);
    expect(convert(68, "f", "c")).toBe(20);
    expect(convert(0, "k", "c")).toBe(-273.15);
    expect(convert(0, "k", "f")).toBe(-459.67);
    expect(convert(32, "f", "k")).toBe(273.15);
    expect(convert(-459.67, "f", "k")).toBe(0);
  });
});

describe("formatValue", () => {
  it("rounds away floating point noise", () => {
    expect(formatValue(0.1 + 0.2, "en-US")).toBe("0.3");
    expect(formatValue(convert(12, "in", "cm"), "es-AR")).toBe("30,48");
    expect(formatValue(convert(1, "ft", "in"), "en-US")).toBe("12");
    expect(formatValue(convert(-17.77777777777778, "c", "f"), "en-US")).toBe("0");
  });

  it("keeps about six significant digits", () => {
    expect(formatValue(convert(10, "lb", "kg"), "en-US")).toBe("4.53592");
    expect(formatValue(convert(60, "mph", "kmh"), "pt-BR")).toBe("96,5606");
    expect(formatValue(convert(1, "mg", "t"), "en-US")).toBe("0.000000001");
  });

  it("never drops whole digits of big numbers", () => {
    expect(formatValue(convert(1, "mi", "mm"), "en-US")).toBe("1,609,344");
    expect(formatValue(convert(1, "t", "mg"), "es-AR")).toBe("1.000.000.000");
  });

  it("writes zero without a sign", () => {
    expect(formatValue(-0, "en-US")).toBe("0");
    expect(formatValue(-1e-30, "en-US")).toBe("0");
  });

  it("can be read back from the field", () => {
    for (const locale of ["es-419", "es-AR", "pt-BR", "en-US"]) {
      for (const value of [1234567.891, 4321.5, 0.000123456789, -459.67, 30.48]) {
        const back = parseNumber(formatValue(value, locale), locale) ?? Number.NaN;
        expect(Math.abs(back - value)).toBeLessThan(Math.abs(value) * 1e-5);
      }
    }
  });
});

describe("temperatureFormula", () => {
  it("writes the formula from one scale to the other", () => {
    expect(temperatureFormula("f", "c", "273.15")).toBe("°C = (°F − 32) × 5 ÷ 9");
    expect(temperatureFormula("c", "f", "273.15")).toBe("°F = °C × 9 ÷ 5 + 32");
    expect(temperatureFormula("k", "f", "273,15")).toBe("°F = (K − 273,15) × 9 ÷ 5 + 32");
    expect(temperatureFormula("f", "k", "273,15")).toBe("K = (°F − 32) × 5 ÷ 9 + 273,15");
    expect(temperatureFormula("c", "c", "273.15")).toBeNull();
  });
});
