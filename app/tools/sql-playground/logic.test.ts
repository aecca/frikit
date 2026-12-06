import { strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import {
  inferColumnTypes,
  isSqliteHeader,
  parseImportTable,
  resultToCsv,
  resultToJson,
  resultToXlsx,
  sanitizeIdentifier,
} from "./logic";
import { readXlsx } from "~/lib/xlsx";

describe("sql-playground logic", () => {
  it("recognizes SQLite binary headers and sanitizes SQL identifiers", () => {
    const sig = new TextEncoder().encode("SQLite format 3\0extra");
    expect(isSqliteHeader(sig)).toBe(true);
    expect(isSqliteHeader(strToU8("not sqlite"))).toBe(false);
    expect(sanitizeIdentifier("Ventas Perú 2026!", "datos")).toBe("ventas_peru_2026");
    expect(sanitizeIdentifier("2026_ventas", "datos")).toBe("t_2026_ventas");
  });

  it("imports CSV tables with unique column names and inferred REAL/TEXT types", () => {
    const tables = parseImportTable(strToU8("Producto,Precio,Codigo\nCafe,12.5,0012\nTe,8,0015"), "menu.csv");
    expect(tables).toHaveLength(1);
    expect(tables[0].tableName).toBe("menu");
    expect(tables[0].columns).toEqual(["producto", "precio", "codigo"]);
    expect(inferColumnTypes(tables[0].columns, tables[0].rows)).toEqual(["TEXT", "REAL", "TEXT"]);
  });

  it("exports query result sets to CSV, JSON, and XLSX", () => {
    const result = {
      columns: ["pais", "total"],
      rows: [
        ["PE", 1370],
        ["MX", 1990.5],
      ],
      durationMs: 2,
    };
    expect(resultToCsv(result)).toContain("PE,1370");
    expect(JSON.parse(resultToJson(result))).toEqual([
      { pais: "PE", total: 1370 },
      { pais: "MX", total: 1990.5 },
    ]);
    const sheets = readXlsx(resultToXlsx(result));
    expect(sheets[0].rows).toEqual([
      ["pais", "total"],
      ["PE", "1370"],
      ["MX", "1990.5"],
    ]);
  });
});
