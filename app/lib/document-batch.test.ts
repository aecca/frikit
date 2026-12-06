import { strToU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { checkRuc } from "~/tools/ruc/logic";
import {
  batchExportName,
  buildExportData,
  exportBatchCsv,
  exportBatchXlsx,
  parseBatchTable,
  pickDocumentColumn,
} from "./document-batch";

describe("document-batch", () => {
  it("parses semicolon CSV exported from Excel and auto-picks the RUC column", () => {
    const csv = "Empresa;RUC;Correo\r\nAcme SAC;20601234565;hola@acme.pe\r\nBeta SRL;20100047218;info@beta.pe\r\nMal;12345;x@y.pe\r\n";
    const table = parseBatchTable("clientes.csv", strToU8(csv));
    expect(table).not.toBeNull();
    expect(table?.delimiter).toBe(";");
    expect(table?.hasHeader).toBe(true);
    expect(table?.headers).toEqual(["Empresa", "RUC", "Correo"]);
    expect(table?.rows).toHaveLength(3);
    expect(pickDocumentColumn(table!.rows, checkRuc)).toBe(1);
  });

  it("handles headerless single-column lists", () => {
    const table = parseBatchTable("rucs.txt", strToU8("20601234565\n20100047218\n"), (n) => `Columna ${n}`);
    expect(table?.hasHeader).toBe(false);
    expect(table?.headers).toEqual(["Columna 1"]);
    expect(table?.rows).toEqual([["20601234565"], ["20100047218"]]);
  });

  it("preserves original columns on table export and writes valid BOM CSV and XLSX", async () => {
    const table = parseBatchTable("clientes.csv", strToU8("Nombre,RUC\nAcme SAC,20601234565\nFalso,20601234560\n"))!;
    const labels = {
      input: "Entrada",
      status: "Estado",
      formatted: "Formato",
      detail: "Detalle",
      valid: "Válido",
      invalid: "No válido",
    };
    const results = [
      { input: "20601234565", valid: true, formatted: "20601234565", detail: "Empresa" },
      { input: "20601234560", valid: false, formatted: "", detail: "El dígito verificador no coincide" },
    ];
    const data = buildExportData(table, results, labels);
    expect(data.headers).toEqual(["Nombre", "RUC", "Estado", "Formato", "Detalle"]);
    expect(data.rows[0]).toEqual(["Acme SAC", "20601234565", "Válido", "20601234565", "Empresa"]);
    expect(data.rows[1]).toEqual(["Falso", "20601234560", "No válido", "", "El dígito verificador no coincide"]);

    const csvBlob = exportBatchCsv(data.headers, data.rows, ",");
    const csvBytes = new Uint8Array(await csvBlob.arrayBuffer());
    expect([...csvBytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const csvText = await csvBlob.text();
    expect(csvText).toContain("Acme SAC,20601234565,Válido,20601234565,Empresa");

    const xlsxBlob = exportBatchXlsx("Resultados", data.headers, data.rows);
    const files = unzipSync(new Uint8Array(await xlsxBlob.arrayBuffer()));
    expect(files["xl/worksheets/sheet1.xml"]).toBeDefined();
    const sheetXml = new TextDecoder().decode(files["xl/worksheets/sheet1.xml"]);
    expect(sheetXml).toContain("Acme SAC");
    expect(sheetXml).toContain("20601234565");
  });

  it("builds export filenames from source file or fallback", () => {
    expect(batchExportName("clientes.csv", "resultados", "xlsx")).toBe("clientes.xlsx");
    expect(batchExportName(null, "resultados", "csv")).toBe("resultados.csv");
  });
});
