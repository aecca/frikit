import { describe, expect, it } from "vitest";
import { blocksFromPdfPageItems, buildDocx, type DocBlock, parseDocx, renderBlocksToPdf } from "./logic";

describe("pdf-word logic", () => {
  it("builds a valid DOCX archive and parses headings, bullets, paragraphs, and tables back cleanly", () => {
    const original: DocBlock[] = [
      { kind: "heading", level: 1, text: "Propuesta Comercial 2026" },
      { kind: "paragraph", text: "Resumen ejecutivo del servicio." },
      { kind: "bullet", text: "Entrega en 10 días hábiles" },
      { kind: "table", rows: [["Servicio", "Monto"], ["Diseño", "S/ 1,200"]] },
    ];
    const docxBytes = buildDocx(original);
    expect(docxBytes[0]).toBe(0x50);
    expect(docxBytes[1]).toBe(0x4b);

    const parsed = parseDocx(docxBytes);
    expect(parsed[0]).toEqual({ kind: "heading", level: 1, text: "Propuesta Comercial 2026" });
    expect(parsed[1]).toEqual({ kind: "paragraph", text: "Resumen ejecutivo del servicio.", bold: false });
    expect(parsed[2]).toEqual({ kind: "bullet", text: "Entrega en 10 días hábiles" });
    expect(parsed[3]).toEqual({ kind: "table", rows: [["Servicio", "Monto"], ["Diseño", "S/ 1,200"]] });
  });

  it("renders parsed DOCX blocks into a valid PDF document", async () => {
    const docx = buildDocx([
      { kind: "heading", level: 1, text: "Contrato de Prestación" },
      { kind: "paragraph", text: "Cláusula primera: el servicio se ejecuta en el navegador." },
    ]);
    const pdfBytes = await renderBlocksToPdf(parseDocx(docx));
    expect(pdfBytes.byteLength).toBeGreaterThan(700);
    expect(new TextDecoder("latin1").decode(pdfBytes.slice(0, 5))).toBe("%PDF-");
  });

  it("reconstructs headings and paragraphs from PDF text items", () => {
    const blocks = blocksFromPdfPageItems([
      { str: "INFORME ANUAL", x: 50, y: 760, height: 18 },
      { str: "Primer párrafo del documento", x: 50, y: 720, height: 10 },
      { str: "que continúa en la siguiente línea.", x: 50, y: 706, height: 10 },
      { str: "Segundo párrafo separado.", x: 50, y: 670, height: 10 },
    ]);
    expect(blocks).toEqual([
      { kind: "heading", level: 1, text: "INFORME ANUAL" },
      { kind: "paragraph", text: "Primer párrafo del documento que continúa en la siguiente línea." },
      { kind: "paragraph", text: "Segundo párrafo separado." },
    ]);
  });
});
