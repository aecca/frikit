import { describe, expect, it } from "vitest";
import { decimalOf, formatMoney, formatNumber, formatPercent, parseAmount, parseNumber, parseNumberList, parseNumberRows } from "./numbers";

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

describe("formatPercent", () => {
  it("writes the percent the way the locale does", () => {
    expect(formatPercent(4.5, "es-UY")).toBe("4,5%");
    expect(formatPercent(9.45, "en-US")).toBe("9.45%");
    expect(formatPercent(79.36, "pt-BR", 1)).toBe("79,4%");
  });
});

describe("formatMoney", () => {
  it("always shows two decimals", () => {
    expect(formatMoney(55307.6, "es-UY")).toBe("55.307,60");
    expect(formatMoney(4000000, "es-AR")).toBe("4.000.000,00");
    expect(formatMoney(1336.254, "en-US")).toBe("1,336.25");
  });
});

describe("parseNumberList", () => {
  const values = (text: string, locale: string, options = {}) => parseNumberList(text, locale, options).values;

  it("reads decimal commas separated by spaces", () => {
    expect(values("12,5 13,2 14,8 15,1 16,4", "es-PE")).toEqual([12.5, 13.2, 14.8, 15.1, 16.4]);
    expect(values("12,5 13,2 14,8", "en-US")).toEqual([12.5, 13.2, 14.8]);
  });

  it("splits on commas followed by a space, semicolons, tabs and lines", () => {
    expect(values("14, 18, 19, 21", "es-PE")).toEqual([14, 18, 19, 21]);
    expect(values("14,18,19,21", "es-PE")).toEqual([14, 18, 19, 21]);
    expect(values("1; 2;3", "es-PE")).toEqual([1, 2, 3]);
    expect(values("1\t2\r\n3\n\n4", "es-PE")).toEqual([1, 2, 3, 4]);
    expect(values("100 200,5 300", "es-AR")).toEqual([100, 200.5, 300]);
  });

  it("uses the other numbers in the list to tell thousands from decimals", () => {
    expect(values("-50.000; 16.000,50", "es-PE")).toEqual([-50000, 16000.5]);
    expect(values("-50000,00\n16000,50\n18000", "en-US")).toEqual([-50000, 16000.5, 18000]);
    expect(values("1.234 2,5", "en-US")).toEqual([1234, 2.5]);
    expect(values("1,234 12.5", "es-AR")).toEqual([1234, 12.5]);
    expect(values("1.234.567 2.345", "es-PE")).toEqual([1234567, 2345]);
  });

  it("falls back to the locale for a lone separator before three digits", () => {
    expect(values("1.234 2.345", "es-PE")).toEqual([1.234, 2.345]);
    expect(values("1.234 2.345", "es-AR")).toEqual([1234, 2345]);
    expect(values("1,234", "en-US")).toEqual([1234]);
    expect(values("1,234", "pt-BR")).toEqual([1.234]);
  });

  it("reads money amounts with three digits after a separator as thousands", () => {
    expect(values("-50.000\n16.000\n18.000", "es-PE", { amounts: true })).toEqual([-50000, 16000, 18000]);
    expect(values("-50,000 16,000", "pt-BR", { amounts: true })).toEqual([-50000, 16000]);
    expect(values("0,125 1.5", "es-PE", { amounts: true })).toEqual([0.125, 1.5]);
  });

  it("reads cells pasted from Excel in either convention", () => {
    expect(values("1.234,56\t2.345,67\r\n3.456,78\t-4.567,89", "en-US")).toEqual([1234.56, 2345.67, 3456.78, -4567.89]);
    expect(values("1,234.56\n2,345.67\n1,234,567.8", "es-AR")).toEqual([1234.56, 2345.67, 1234567.8]);
    expect(values("S/ 1,234.56\n(2,500.00)\nUS$ -300\n- 45", "es-PE")).toEqual([1234.56, -2500, -300, -45]);
    expect(values("R$ 1.234,56 12,5%", "pt-BR")).toEqual([1234.56, 12.5]);
    expect(values("1,5E+03 2.5e-3", "es-PE")).toEqual([1500, 0.0025]);
  });

  it("reads non-breaking spaces and the minus sign that formatted numbers carry", () => {
    expect(values("1 234 567,89 1 000 −7", "pt-PT")).toEqual([1234567.89, 1000, -7]);
    expect(values(new Intl.NumberFormat("es-CR").format(-1234567.5), "es-CR")).toEqual([-1234567.5]);
  });

  it("skips a header line and reports what it can't read", () => {
    expect(parseNumberList("Ventas\n12\n13", "es-PE")).toEqual({ values: [12, 13], invalid: [] });
    expect(parseNumberList("12 abc 13 1..2 -", "es-PE")).toEqual({ values: [12, 13], invalid: ["abc", "1..2", "-"] });
    expect(parseNumberList("abc", "es-PE")).toEqual({ values: [], invalid: ["abc"] });
    expect(parseNumberList("   \n ", "es-PE")).toEqual({ values: [], invalid: [] });
  });
});

describe("parseNumberRows", () => {
  const rows = (text: string, locale: string, columns = 2) =>
    parseNumberRows(text, locale, { columns }).map((row) => row.cells.map((cell) => cell.value));

  it("keeps each line as a row of cells", () => {
    expect(rows("1, 2.8\n2, 4.9", "es-PE")).toEqual([[1, 2.8], [2, 4.9]]);
    expect(rows("1,5; 2,8\n2,5; 4,9", "es-PE")).toEqual([[1.5, 2.8], [2.5, 4.9]]);
    expect(rows("1,5 2,8", "en-US")).toEqual([[1.5, 2.8]]);
    expect(rows("1.5,2.8", "es-AR")).toEqual([[1.5, 2.8]]);
    expect(rows("x\ty\n1\t2", "es-PE")).toEqual([[1, 2]]);
  });

  it("splits a comma when a row needs more cells", () => {
    expect(rows("1,2\n3,4", "en-US")).toEqual([[1, 2], [3, 4]]);
    expect(rows("10,5", "es-AR", 1)).toEqual([[10.5]]);
  });

  it("keeps text cells so a caller can read dates", () => {
    const parsed = parseNumberRows("15/01/2026 -50.000\n2026-07-01; 16.000,50\n15.01.2027,24000", "es-PE", { columns: 2, amounts: true });
    expect(parsed.map((row) => row.cells.map((cell) => [cell.text, cell.value]))).toEqual([
      [["15/01/2026", null], ["-50.000", -50000]],
      [["2026-07-01", null], ["16.000,50", 16000.5]],
      [["15.01.2027", null], ["24000", 24000]],
    ]);
    expect(parsed.map((row) => row.line)).toEqual([1, 2, 3]);
  });
});

describe("parseAmount", () => {
  const value = (text: string, decimal: "." | ",") => parseAmount(text, decimal)?.value ?? null;

  it("reads amounts with the column's decimal separator", () => {
    expect(value("1.234,56", ",")).toBe(1234.56);
    expect(value("999,00", ",")).toBe(999);
    expect(value("8,90", ",")).toBe(8.9);
    expect(value("1.234.567", ",")).toBe(1234567);
    expect(value("1 234,5", ",")).toBe(1234.5);
    expect(value("1,234.56", ".")).toBe(1234.56);
    expect(value("1'234.56", ".")).toBe(1234.56);
    expect(value("1.234", ".")).toBe(1.234);
    expect(value("1.234", ",")).toBe(1234);
    expect(value(".5", ".")).toBe(0.5);
  });

  it("rejects text that is not one amount", () => {
    expect(value("1.234,56", ".")).toBeNull();
    expect(value("12.5", ",")).toBeNull();
    expect(value("1.2.3", ".")).toBeNull();
    expect(value("1,23,456", ".")).toBeNull();
    expect(value("15/03/2026", ",")).toBeNull();
    expect(value("2026-03-15", ".")).toBeNull();
    expect(value("PENDIENTE", ",")).toBeNull();
    expect(value("S/N", ",")).toBeNull();
    expect(value("", ",")).toBeNull();
    expect(value("-", ",")).toBeNull();
  });

  it("keeps codes with leading zeros and long identifiers as text", () => {
    expect(value("00123", ",")).toBeNull();
    expect(value("0012,5", ",")).toBeNull();
    expect(value("1234567890123456", ".")).toBeNull();
    expect(value("0", ",")).toBe(0);
    expect(value("0,5", ",")).toBe(0.5);
  });

  it("reads currency marks, percents and negative forms", () => {
    expect(parseAmount("S/ 50,00", ",")).toMatchObject({ value: 50, decimals: 2, prefix: "S/ ", suffix: "", percent: false });
    expect(parseAmount("S/. 4,955.10", ".")).toMatchObject({ value: 4955.1, decimals: 2, prefix: "S/. ", grouped: true });
    expect(parseAmount("S/.44.90", ".")).toMatchObject({ value: 44.9, prefix: "S/." });
    expect(parseAmount("R$ 1.234,56", ",")).toMatchObject({ value: 1234.56, prefix: "R$ " });
    expect(parseAmount("US$1,000", ".")).toMatchObject({ value: 1000, prefix: "US$" });
    expect(parseAmount("12,50 €", ",")).toMatchObject({ value: 12.5, suffix: " €" });
    expect(parseAmount("100 USD", ".")).toMatchObject({ value: 100, suffix: " USD" });
    expect(parseAmount("15,3 %", ",")).toMatchObject({ value: 0.153, decimals: 1, percent: true });
    expect(value("-5%", ".")).toBe(-0.05);
    expect(value("-12,50", ",")).toBe(-12.5);
    expect(value("\u221212,50", ",")).toBe(-12.5);
    expect(value("S/ -12,50", ",")).toBe(-12.5);
    expect(value("-S/ 12,50", ",")).toBe(-12.5);
    expect(parseAmount("(1.234,56)", ",")).toMatchObject({ value: -1234.56, parentheses: true });
    expect(value("1.234,56-", ",")).toBe(-1234.56);
    expect(value("1,5E+03", ",")).toBe(1500);
    expect(value("2.5e-3", ".")).toBe(0.0025);
  });

  it("knows each locale's decimal separator", () => {
    expect(decimalOf("es-AR")).toBe(",");
    expect(decimalOf("pt-BR")).toBe(",");
    expect(decimalOf("es-PE")).toBe(".");
    expect(decimalOf("en-US")).toBe(".");
  });
});
