import { describe, expect, it } from "vitest";
import { cellValue, documentDecimal, planColumn } from "./values";

function day(year: number, month: number, date: number) {
  return Math.round((Date.UTC(year, month - 1, date) - Date.UTC(1899, 11, 30)) / 86400000);
}

function read(cells: string[], fallback: "." | "," | null = null, locale = "es-PE") {
  const plan = planColumn(cells, fallback, locale);
  return { kind: plan.kind, values: cells.map((cell) => cellValue(cell, plan, locale)) };
}

describe("cell types", () => {
  it("reads amounts with currency, both decimal marks and negative signs", () => {
    expect(read(["S/ 1,250.50", "S/ 80.00", "(45.00)", "120.50-"])).toEqual({ kind: "money", values: [1250.5, 80, -45, -120.5] });
    expect(read(["R$ 2.340,75", "R$ 15,00", "-3,50"])).toEqual({ kind: "money", values: [2340.75, 15, -3.5] });
    expect(read(["US$ 1,200", "US$ 35", "US$ 12.40"])).toEqual({ kind: "money", values: [1200, 35, 12.4] });
    expect(read(["1 234,56", "12 000,00"])).toEqual({ kind: "money", values: [1234.56, 12000] });
    expect(read(["2", "15", "1.500"], null, "es-ES")).toEqual({ kind: "number", values: [2, 15, 1500] });
    expect(read(["2", "15", "1.500"], null, "es-PE")).toEqual({ kind: "number", values: [2, 15, 1.5] });
  });

  it("decides 3.745 by its column first, then by the document", () => {
    expect(read(["3.745", "3.752"], ".").values).toEqual([3.745, 3.752]);
    expect(read(["3.745", "3.752"], ",").values).toEqual([3745, 3752]);
    expect(read(["3.745", "0.98"], ",").values).toEqual([3.745, 0.98]);
    expect(documentDecimal(["4,956.91", "3.745", "20,187.31"])).toBe(".");
    expect(documentDecimal(["4.956,91", "3,745"])).toBe(",");
    expect(documentDecimal(["Pago", "12"])).toBeNull();
  });

  it("keeps codes, IDs and percentages as text", () => {
    expect(read(["000451", "000452"])).toEqual({ kind: "text", values: ["000451", "000452"] });
    expect(read(["20100047218", "20512345678"]).kind).toBe("text");
    expect(read(["18 %", "10 %"]).kind).toBe("text");
    expect(read(["F001-482", "F001-483"]).kind).toBe("text");
  });

  it("reads dates day first unless the column says otherwise", () => {
    expect(read(["01/11/2026", "15/11/2026"])).toEqual({ kind: "date", values: [day(2026, 11, 1), day(2026, 11, 15)] });
    expect(read(["11/01/2026", "11/15/2026"])).toEqual({ kind: "date", values: [day(2026, 11, 1), day(2026, 11, 15)] });
    expect(read(["02/03/2026"], null, "en-US").values).toEqual([day(2026, 2, 3)]);
    expect(read(["2026-11-01", "18 de diciembre de 2026", "15-ene-26", "3 Dec 2026"])).toEqual({
      kind: "date",
      values: [day(2026, 11, 1), day(2026, 12, 18), day(2026, 1, 15), day(2026, 12, 3)],
    });
    expect(read(["31/02/2026", "30/02/2026"]).kind).toBe("text");
    expect(read(["01/11/2026 10:42", "02/11/2026 11:00"]).kind).toBe("text");
  });

  it("leaves cells it cannot read as they are", () => {
    expect(read(["S/ 10.00", "S/ 12.50", "S/ 9.90", "S/ 7.00", "pendiente"]).values).toEqual([10, 12.5, 9.9, 7, "pendiente"]);
    expect(read(["", "—", "S/ 5.00"]).values).toEqual([undefined, "—", 5]);
  });
});
