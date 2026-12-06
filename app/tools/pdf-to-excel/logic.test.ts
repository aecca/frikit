import { describe, expect, it } from "vitest";
import { readXlsx } from "~/lib/xlsx";
import {
  buildPdfExcelBytes,
  extractTableFromPageItems,
  parseTableNumber,
  type PdfCellItem,
  tablesToCsv,
  tablesToTsv,
} from "./logic";

describe("pdf-to-excel logic", () => {
  it("extracts aligned rows and columns from positioned PDF text items (including right-aligned amounts)", () => {
    const items: PdfCellItem[] = [
      // Header row at y=740
      { str: "Fecha", x: 50, y: 740, width: 32, height: 10 },
      { str: "Concepto", x: 140, y: 740, width: 55, height: 10 },
      { str: "Monto", x: 430, y: 740, width: 35, height: 10 },
      // Row 1 at y=720 (Concepto split into two adjacent fragments)
      { str: "2026-03-01", x: 50, y: 720, width: 54, height: 10 },
      { str: "Pago", x: 140, y: 720, width: 24, height: 10 },
      { str: "proveedor", x: 168, y: 720, width: 48, height: 10 },
      { str: "S/ 1,250.50", x: 420, y: 720, width: 52, height: 10 },
      // Row 2 at y=700
      { str: "2026-03-02", x: 50, y: 700, width: 54, height: 10 },
      { str: "Comision", x: 140, y: 700, width: 44, height: 10 },
      { str: "(45.00)", x: 432, y: 700, width: 36, height: 10 },
    ];

    const rows = extractTableFromPageItems(items);
    expect(rows).toEqual([
      ["Fecha", "Concepto", "Monto"],
      ["2026-03-01", "Pago proveedor", "S/ 1,250.50"],
      ["2026-03-02", "Comision", "(45.00)"],
    ]);
  });

  it("parses currency, LATAM decimals, and negative amounts while keeping RUC/ID strings as text", () => {
    expect(parseTableNumber("S/ 1,250.50")).toEqual({ value: 1250.5, isMoney: true });
    expect(parseTableNumber("R$ 2.340,75")).toEqual({ value: 2340.75, isMoney: true });
    expect(parseTableNumber("(45.00)")).toEqual({ value: -45, isMoney: false });
    expect(parseTableNumber("20100047218")).toBeNull(); // 11-digit RUC stays text
    expect(parseTableNumber("000451")).toBeNull(); // leading-zero code stays text
  });

  it("builds valid multi-sheet and combined .xlsx files plus CSV and TSV outputs", () => {
    const pages = [
      {
        page: 1,
        rows: [
          ["Fecha", "Detalle", "Total"],
          ["2026-01-10", "Factura F001", "$120.00"],
        ],
      },
      {
        page: 2,
        rows: [["2026-01-11", "Factura F002", "$80.50"]],
      },
    ];

    const combinedBytes = buildPdfExcelBytes({
      pages,
      mode: "combined",
      firstRowHeader: true,
      combinedName: "Datos",
      pageSheetName: (p) => `Pag ${p}`,
      columnLabel: (i) => `Col ${i}`,
    });
    const combinedSheets = readXlsx(combinedBytes);
    expect(combinedSheets).toHaveLength(1);
    expect(combinedSheets[0].rows).toEqual([
      ["Fecha", "Detalle", "Total"],
      ["2026-01-10", "Factura F001", "120"],
      ["2026-01-11", "Factura F002", "80.5"],
    ]);

    const perPageBytes = buildPdfExcelBytes({
      pages,
      mode: "per-page",
      firstRowHeader: false,
      combinedName: "Datos",
      pageSheetName: (p) => `Pag ${p}`,
      columnLabel: (i) => `Col ${i}`,
    });
    expect(readXlsx(perPageBytes)).toHaveLength(2);

    expect(tablesToCsv(pages)).toContain("2026-01-10,Factura F001,$120.00");
    expect(tablesToTsv(pages)).toContain("2026-01-11\tFactura F002\t$80.50");
  });
});
