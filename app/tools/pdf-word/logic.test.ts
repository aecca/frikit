import { describe, expect, it } from "vitest";
import { writeDocx } from "./docx";
import { parseDocx, renderBlocksToPdf } from "./logic";
import type { Block, Paragraph, WordDocument } from "./model";

const margins = { top: 72, right: 72, bottom: 72, left: 72, header: 36, footer: 36 };

function wordFile(blocks: Block[]) {
  const doc: WordDocument = { title: "Propuesta", font: "Calibri", size: 11, margins, pages: [{ width: 595.3, height: 841.9, blocks }], header: [], footer: [] };
  return writeDocx(doc);
}

function paragraph(text: string, extra: Partial<Paragraph> = {}): Paragraph {
  return { kind: "paragraph", runs: [{ text }], ...extra };
}

function cell(text: string) {
  return { blocks: [paragraph(text)], span: 1 };
}

describe("word to pdf", () => {
  it("reads headings, list items, paragraphs and tables from a Word file", () => {
    const docx = wordFile([
      paragraph("Propuesta Comercial 2026", { heading: 1 }),
      paragraph("Resumen ejecutivo del servicio."),
      paragraph("Entrega en 10 días hábiles", { list: { id: 0, level: 0, format: "bullet", start: 1, suffix: ".", marker: "•" } }),
      {
        kind: "table",
        columns: [200, 200],
        rows: [{ cells: [cell("Servicio"), cell("Monto")] }, { cells: [cell("Diseño"), cell("S/ 1,200")] }],
      },
    ]);

    expect(parseDocx(docx)).toEqual([
      { kind: "heading", level: 1, text: "Propuesta Comercial 2026" },
      { kind: "paragraph", text: "Resumen ejecutivo del servicio.", bold: false },
      { kind: "bullet", text: "Entrega en 10 días hábiles" },
      { kind: "table", rows: [["Servicio", "Monto"], ["Diseño", "S/ 1,200"]] },
    ]);
  });

  it("turns a Word file into a PDF", async () => {
    const docx = wordFile([paragraph("Contrato de Prestación", { heading: 1 }), paragraph("Cláusula primera: el servicio se ejecuta en el navegador.")]);
    const pdf = await renderBlocksToPdf(parseDocx(docx));
    expect(pdf.byteLength).toBeGreaterThan(700);
    expect(new TextDecoder("latin1").decode(pdf.slice(0, 5))).toBe("%PDF-");
  });
});
