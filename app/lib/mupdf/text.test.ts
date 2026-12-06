import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { protectPdf } from "./document";
import { extractText, pageText, type TextLine } from "./text";

function line(text: string, x: number, y: number, w = 100, h = 12): TextLine {
  return { text, y, bbox: { x, y: y - h + 2, w, h } };
}

describe("pageText", () => {
  it("keeps lines, separates blocks and joins cells of the same row", () => {
    const text = pageText([
      { type: "text", lines: [line("Primera línea  ", 50, 100), line("segunda línea", 50, 114)] },
      { type: "image" },
      { type: "text", lines: [line("Mes", 50, 200, 30)] },
      { type: "text", lines: [line("Total", 120, 200, 40), line("   ", 50, 214), line("Enero", 50, 214, 40), line("S/ 45", 120, 214, 40)] },
    ]);
    expect(text).toBe("Primera línea\nsegunda línea\n\nMes Total\nEnero S/ 45");
  });

  it("does not join a line that starts to the left or on another baseline", () => {
    const text = pageText([
      { type: "text", lines: [line("Columna derecha", 300, 100)] },
      { type: "text", lines: [line("Columna izquierda", 50, 100), line("Índice²", 160, 94)] },
    ]);
    expect(text).toBe("Columna derecha\n\nColumna izquierda\nÍndice²");
  });

  it("returns nothing for pages without text", () => {
    expect(pageText([])).toBe("");
    expect(pageText([{ type: "image" }, { type: "text", lines: [line(" ", 0, 0)] }])).toBe("");
  });
});

describe("extractText", () => {
  async function sample() {
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.Helvetica);
    const first = document.addPage([595, 842]);
    first.drawText("Informe mensual", { x: 50, y: 780, size: 20, font });
    first.drawText("La cooperativa abrió una oficina.", { x: 50, y: 720, size: 11, font });
    first.drawText("Atiende de lunes a sábado.", { x: 50, y: 706, size: 11, font });
    first.drawText("Enero", { x: 50, y: 600, size: 11, font });
    first.drawText("S/ 45 300", { x: 250, y: 600, size: 11, font });
    document.addPage([595, 842]);
    const form = document.getForm();
    const third = document.addPage([595, 842]);
    third.drawText("Nombre", { x: 50, y: 760, size: 11, font });
    const field = form.createTextField("nombre");
    field.setText("María Quispe");
    field.addToPage(third, { x: 50, y: 720, width: 300, height: 20, font });
    return document.save();
  }

  it("reads every page in order, with form values", async () => {
    const pages = await extractText(await sample());
    expect(pages).toEqual([
      "Informe mensual\n\nLa cooperativa abrió una oficina.\nAtiende de lunes a sábado.\n\nEnero S/ 45 300",
      "",
      "Nombre\n\nMaría Quispe",
    ]);
  });

  it("asks for the password of a locked file", async () => {
    const locked = await protectPdf(await sample(), "clave");
    await expect(extractText(locked)).rejects.toMatchObject({ fault: "password" });
  });
});
