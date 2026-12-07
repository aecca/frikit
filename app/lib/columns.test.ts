import { describe, expect, it } from "vitest";
import { amountFormat, cellValue, dateFormat, dayFirst, inferColumn, isoDate, parseDate } from "./columns";
import { parseAmount } from "./numbers";

const spanish = { decimal: "." as const, dayFirst: true };

describe("parseDate", () => {
  it("reads day-first, month-first and ISO dates", () => {
    expect(parseDate("15/03/2026", true)).toMatchObject({ year: 2026, month: 3, day: 15, time: false, order: "dmy" });
    expect(parseDate("03/15/2026", false)).toMatchObject({ year: 2026, month: 3, day: 15, order: "mdy" });
    expect(parseDate("2026-03-15", true)).toMatchObject({ year: 2026, month: 3, day: 15, order: "ymd" });
    expect(parseDate("2026-03-15T14:30:05", false)).toMatchObject({ hour: 14, minute: 30, second: 5, time: true, seconds: true });
    expect(parseDate("15.03.2026", true)).toMatchObject({ day: 15, month: 3 });
    expect(parseDate("15-03-26", true)).toMatchObject({ year: 2026 });
    expect(parseDate("01/02/95", true)).toMatchObject({ year: 1995, month: 2, day: 1 });
    expect(parseDate("3/15/2026 2:30 PM", false)).toMatchObject({ hour: 14, minute: 30, time: true, seconds: false });
    expect(parseDate("15/03/2026 2:30 a. m.", true)).toMatchObject({ hour: 2, minute: 30 });
  });

  it("rejects impossible dates and lookalikes", () => {
    expect(parseDate("31/02/2026", true)).toBeNull();
    expect(parseDate("29/02/2025", true)).toBeNull();
    expect(parseDate("29/02/2024", true)).not.toBeNull();
    expect(parseDate("15/03/2026", false)).toBeNull();
    expect(parseDate("12.10.20", true)).toBeNull();
    expect(parseDate("2026-13-01", true)).toBeNull();
    expect(parseDate("15/03/2026 25:00", true)).toBeNull();
    expect(parseDate("1.234.567", true)).toBeNull();
  });

  it("finds whether a locale writes the day first", () => {
    expect(dayFirst("es-PE")).toBe(true);
    expect(dayFirst("pt-BR")).toBe(true);
    expect(dayFirst("en-US")).toBe(false);
    expect(dayFirst("en-GB")).toBe(true);
  });
});

describe("inferColumn", () => {
  it("picks the decimal separator from the values themselves", () => {
    const amounts = ["1.234,56", "999,00", "S/ 50,00", "-12,50", "8,90"];
    expect(inferColumn(amounts, spanish)).toMatchObject({ kind: "number", decimal: ",", integer: false, grouped: true });
    expect(inferColumn(["S/. 44.90", "S/. 4,955.10", ""], { decimal: ",", dayFirst: true })).toMatchObject({ kind: "number", decimal: "." });
    expect(inferColumn(["1.234", "2.500"], { decimal: ",", dayFirst: true })).toMatchObject({ kind: "number", decimal: "," });
    expect(inferColumn(["1.234", "2.500"], spanish)).toMatchObject({ kind: "number", decimal: "." });
    expect(inferColumn(["10", "20", "-"], spanish)).toMatchObject({ kind: "number", integer: true });
  });

  it("finds date columns and their order", () => {
    expect(inferColumn(["15/03/2026", "02/03/2026", "01/03/2026"], spanish)).toMatchObject({ kind: "date", dayFirst: true, time: false });
    expect(inferColumn(["03/15/2026", "03/02/2026"], spanish)).toMatchObject({ kind: "date", dayFirst: false });
    expect(inferColumn(["01/02/2026", "03/04/2026"], { decimal: ".", dayFirst: false })).toMatchObject({ kind: "date", dayFirst: false });
    expect(inferColumn(["2026-03-15 10:00", "2026-03-16"], spanish)).toMatchObject({ kind: "date", time: true });
  });

  it("keeps text, codes and mixed columns as text", () => {
    expect(inferColumn(["Ana", "Luis"], spanish).kind).toBe("text");
    expect(inferColumn(["00123", "00456"], spanish).kind).toBe("text");
    expect(inferColumn(["12", "pendiente"], spanish).kind).toBe("text");
    expect(inferColumn(["", " "], spanish).kind).toBe("text");
  });
});

describe("cell values and formats", () => {
  it("reads one cell with its column's settings", () => {
    expect(cellValue("1.234,56", { decimal: ",", dayFirst: true })).toMatchObject({ type: "number", amount: { value: 1234.56 } });
    expect(cellValue("15/03/2026", { decimal: ",", dayFirst: true })).toMatchObject({ type: "date", parts: { day: 15, month: 3 } });
    expect(cellValue("N/A", { decimal: ",", dayFirst: true })).toBeNull();
    expect(cellValue("Ana", { decimal: ",", dayFirst: true })).toBeNull();
  });

  it("writes Excel number formats that show the value as it was written", () => {
    const format = (text: string, decimal: "." | ",", grouped: boolean) => {
      const amount = parseAmount(text, decimal);
      if (!amount) throw new Error(text);
      return amountFormat(amount, grouped);
    };
    expect(format("1.234,56", ",", true)).toBe("#,##0.00");
    expect(format("8,9", ",", false)).toBe("0.0");
    expect(format("S/ 50,00", ",", true)).toBe('"S/ "#,##0.00');
    expect(format("12,50 €", ",", false)).toBe('0.00" €"');
    expect(format("15,3 %", ",", false)).toBe("0.0%");
    expect(format("(1.234,56)", ",", true)).toBe("#,##0.00;(#,##0.00)");
    expect(format("1,5E+03", ",", false)).toBe("0.00E+00");
    const date = parseDate("15/03/2026 14:30", true);
    if (!date) throw new Error("date");
    expect(dateFormat(date)).toBe("dd/mm/yyyy hh:mm");
    expect(dateFormat(date, false)).toBe("dd/mm/yyyy");
    expect(isoDate(date, false)).toBe("2026-03-15");
    expect(isoDate(date, true)).toBe("2026-03-15 14:30:00");
  });
});
