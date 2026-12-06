import { strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { readXlsx, writeXlsx } from "~/lib/xlsx";
import { exportTableCsv, exportTableJson, exportTableXlsx, parseTableBytes, splitHeader, transformRows } from "./logic";

describe("table-viewer logic", () => {
  it("round-trips multi-sheet XLSX files without external dependencies", () => {
    const bytes = writeXlsx([
      {
        name: "Ventas",
        columns: [
          { header: "Cliente", kind: "text", width: 20 },
          { header: "Monto", kind: "money", width: 14 },
        ],
        rows: [
          ["Acme & Co", 1250],
          ["Beta", 900],
        ],
      },
      {
        name: "Resumen",
        columns: [{ header: "Total", kind: "number", width: 12 }],
        rows: [[2150]],
      },
    ]);

    const parsed = readXlsx(bytes);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].name).toBe("Ventas");
    expect(parsed[0].rows).toEqual([
      ["Cliente", "Monto"],
      ["Acme & Co", "1250"],
      ["Beta", "900"],
    ]);
    expect(parsed[1].rows).toEqual([["Total"], ["2150"]]);
  });

  it("auto-detects semicolon CSV and filters, deduplicates, and sorts rows", () => {
    const csv = strToU8("Nombre;Monto\nAna;200\nLuis;50\nAna;200\n;\nCarlos;1200\n");
    const parsed = parseTableBytes(csv, "clientes.csv");
    expect(parsed.format).toBe("csv");
    const { headers, body } = splitHeader(parsed.sheets[0].rows, true, (i) => `Col ${i}`);
    expect(headers).toEqual(["Nombre", "Monto"]);

    const cleaned = transformRows({
      body,
      query: "",
      dedupe: true,
      dropEmpty: true,
      sort: { column: 1, direction: "desc" },
    });
    expect(cleaned.removedDupes).toBe(1);
    expect(cleaned.rows.map((r) => r[0])).toEqual(["Carlos", "Ana", "Luis"]);

    const filtered = transformRows({
      body: cleaned.rows,
      query: "luis",
      dedupe: false,
      dropEmpty: false,
      sort: null,
    });
    expect(filtered.rows).toEqual([["Luis", "50"]]);
  });

  it("exports valid CSV, XLSX, and JSON blobs", async () => {
    const headers = ["A", "B"];
    const rows = [["x", "10"]];
    const csvBlob = exportTableCsv(headers, rows);
    expect(await csvBlob.text()).toContain("A,B");
    const jsonBlob = exportTableJson(headers, rows);
    expect(JSON.parse(await jsonBlob.text())).toEqual([{ A: "x", B: "10" }]);
    const xlsxBlob = exportTableXlsx("Datos", headers, rows);
    const roundtrip = readXlsx(new Uint8Array(await xlsxBlob.arrayBuffer()));
    expect(roundtrip[0].rows).toEqual([
      ["A", "B"],
      ["x", "10"],
    ]);
  });
});
