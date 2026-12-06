import { describe, expect, it } from "vitest";
import { langs } from "~/lib/paths";
import {
  calculateVat,
  countries,
  countryFromLanguages,
  countryNames,
  rateOnSubtotal,
  readAmount,
  readRate,
  toCents,
  vat,
} from "./logic";

describe("standard rates", () => {
  it("holds each country's general rate and tax name as of December 2026", () => {
    expect(Object.fromEntries(countries.map((country) => [country, `${vat[country].tax} ${vat[country].rate}`]))).toEqual({
      ar: "IVA 21",
      bo: "IVA 13",
      cl: "IVA 19",
      co: "IVA 19",
      cr: "IVA 13",
      do: "ITBIS 18",
      ec: "IVA 15",
      es: "IVA 21",
      gt: "IVA 12",
      hn: "ISV 15",
      mx: "IVA 16",
      ni: "IVA 15",
      pa: "ITBMS 7",
      pe: "IGV 18",
      pt: "IVA 23",
      py: "IVA 10",
      sv: "IVA 13",
      uy: "IVA 22",
      ve: "IVA 16",
    });
  });

  it("charges only Bolivia's IVA inside the price", () => {
    expect(countries.filter((country) => vat[country].inPrice)).toEqual(["bo"]);
  });

  it("names every country in every language", () => {
    for (const lang of langs) {
      for (const country of countries) expect(countryNames[lang][country]).toBeTruthy();
    }
  });
});

describe("adding and removing the tax", () => {
  it("adds the tax to a subtotal", () => {
    expect(calculateVat(100_000, 18, "add")).toEqual({ subtotal: 100_000, tax: 18_000, total: 118_000 });
    expect(calculateVat(10_000, 15, "add")).toEqual({ subtotal: 10_000, tax: 1500, total: 11_500 });
  });

  it("takes the tax out of a total, keeping subtotal plus tax equal to the total", () => {
    expect(calculateVat(118_000, 18, "remove")).toEqual({ subtotal: 100_000, tax: 18_000, total: 118_000 });
    expect(calculateVat(10_000, 18, "remove")).toEqual({ subtotal: 8475, tax: 1525, total: 10_000 });
    expect(calculateVat(110_000, 10, "remove")).toEqual({ subtotal: 100_000, tax: 10_000, total: 110_000 });
    expect(calculateVat(11_200, 12, "remove")).toEqual({ subtotal: 10_000, tax: 1200, total: 11_200 });
  });

  it("rounds cents half up without floating point slips", () => {
    expect(calculateVat(25, 18, "add")).toEqual({ subtotal: 25, tax: 5, total: 30 });
    expect(calculateVat(1005, 10.5, "add")).toEqual({ subtotal: 1005, tax: 106, total: 1111 });
    expect(toCents(2.675)).toBe(268);
    expect(toCents(1.005)).toBe(101);
  });

  it("computes Bolivia's IVA as 13 % of the final price", () => {
    expect(calculateVat(10_000, 13, "remove", true)).toEqual({ subtotal: 8700, tax: 1300, total: 10_000 });
    expect(calculateVat(8700, 13, "add", true)).toEqual({ subtotal: 8700, tax: 1300, total: 10_000 });
    expect(rateOnSubtotal(13)).toBeCloseTo(14.9425, 4);
  });

  it("handles a zero rate and negative amounts, like credit notes", () => {
    expect(calculateVat(5000, 0, "add")).toEqual({ subtotal: 5000, tax: 0, total: 5000 });
    expect(calculateVat(-10_000, 18, "add")).toEqual({ subtotal: -10_000, tax: -1800, total: -11_800 });
    expect(calculateVat(-11_800, 18, "remove")).toEqual({ subtotal: -10_000, tax: -1800, total: -11_800 });
  });
});

describe("reading what people type", () => {
  it("reads amounts in either format", () => {
    expect(readAmount("1.250,50", "es-419")).toEqual({ kind: "value", value: 125_050 });
    expect(readAmount("1,250.50", "pt-BR")).toEqual({ kind: "value", value: 125_050 });
    expect(readAmount("", "es-419")).toEqual({ kind: "empty" });
    expect(readAmount("abc", "es-419")).toEqual({ kind: "invalid" });
    expect(readAmount("10000000000000", "es-419")).toEqual({ kind: "invalid" });
  });

  it("reads rates from 0 to under 100, with or without %", () => {
    expect(readRate("18", "es-419")).toEqual({ kind: "value", value: 18 });
    expect(readRate("18 %", "es-419")).toEqual({ kind: "value", value: 18 });
    expect(readRate("10,5", "es-AR")).toEqual({ kind: "value", value: 10.5 });
    expect(readRate("0", "es-419")).toEqual({ kind: "value", value: 0 });
    expect(readRate(" ", "es-419")).toEqual({ kind: "empty" });
    expect(readRate("100", "es-419")).toEqual({ kind: "invalid" });
    expect(readRate("-1", "es-419")).toEqual({ kind: "invalid" });
  });
});

describe("default country", () => {
  it("follows the browser's region, then the page language", () => {
    expect(countryFromLanguages(["es-CO"], "es")).toBe("co");
    expect(countryFromLanguages(["es-419", "es-DO"], "es")).toBe("do");
    expect(countryFromLanguages(["es-ES"], "es")).toBe("es");
    expect(countryFromLanguages(["es"], "es")).toBe("pe");
    expect(countryFromLanguages(["pt-BR"], "pt")).toBe("pt");
    expect(countryFromLanguages(["en-US"], "en")).toBe("pe");
  });
});
