import { strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { readXlsx } from "~/lib/xlsx";
import {
  classifyRows,
  defaultRules,
  exportClassifiedCsv,
  exportClassifiedXlsx,
  parseClassifierFile,
  readRules,
} from "./logic";

const sampleCsv = `Fecha,Concepto,Monto
2026-03-01,Uber viaje oficina,28.50
2026-03-02,Amazon Web Services nube,420.00
2026-03-03,Supermercado Wong compra,185.40
2026-03-04,Cabify aeropuerto,62.00
2026-03-05,Cloudflare Pro mensual,80.00
2026-03-06,Restaurante almuerzo equipo,142.00
2026-03-07,SUNAT pago impuestos,510.00
2026-03-08,Luz del Sur recibo,195.80
2026-03-09,Figma suscripcion anual,150.00
2026-03-10,Pago proveedor externo,310.00`;

describe("data-classifier logic", () => {
  it("classifies rows by keyword and regex rules, supports manual overrides, and computes category summaries", () => {
    const { headers, rows } = parseClassifierFile(strToU8(sampleCsv), "gastos.csv");
    expect(headers).toEqual(["Fecha", "Concepto", "Monto"]);
    expect(rows).toHaveLength(10);

    const result = classifyRows({
      rows,
      textCol: 1,
      amountCol: 2,
      rules: [...defaultRules, { id: "r5", category: "Proveedores", patterns: "/proveedor/i" }],
      overrides: {},
      uncategorized: "Sin categoría",
    });

    expect(result.categories[0]).toBe("Transporte");
    expect(result.categories[1]).toBe("Software y nube");
    expect(result.categories[9]).toBe("Proveedores");
    expect(result.totalSum).toBeCloseTo(2083.7, 1);
    expect(result.summary[0].category).toBe("Servicios e impuestos");
  });

  it("exports a 2-sheet Excel workbook (classified rows + pivot summary) and CSV", () => {
    const { headers, rows } = parseClassifierFile(strToU8(sampleCsv), "gastos.csv");
    const result = classifyRows({
      rows,
      textCol: 1,
      amountCol: 2,
      rules: defaultRules,
      overrides: { 9: "Operaciones" },
      uncategorized: "Otros",
    });

    const bytes = exportClassifiedXlsx({
      headers,
      rows,
      result,
      amountCol: 2,
      labels: {
        categoryCol: "Categoría",
        dataSheet: "Datos",
        summarySheet: "Resumen",
        countCol: "Filas",
        sumCol: "Total",
        shareCol: "%",
      },
    });
    const sheets = readXlsx(bytes);
    expect(sheets).toHaveLength(2);
    expect(sheets[0].rows[0]).toContain("Categoría");
    expect(sheets[1].name).toBe("Resumen");

    const csv = exportClassifiedCsv(headers, rows, result.categories, "Categoría");
    expect(csv).toContain("Operaciones");
  });
});

describe("saved rules", () => {
  it("reads back the rules and skips broken or repeated ones", () => {
    expect(readRules(null)).toBeNull();
    expect(readRules({ id: "r1" })).toBeNull();
    expect(readRules([])).toEqual([]);
    expect(
      readRules([
        { id: "r1", category: "Viajes", patterns: "uber, /taxi\\d+/" },
        { id: "r1", category: "Otra", patterns: "x" },
        { category: "Sin id", patterns: "y" },
        "regla",
        { id: "r2", category: 5, patterns: null },
      ]),
    ).toEqual([
      { id: "r1", category: "Viajes", patterns: "uber, /taxi\\d+/" },
      { id: "r2", category: "", patterns: "" },
    ]);
  });
});
