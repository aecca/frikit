import { describe, expect, it } from "vitest";
import { newPdf } from "~/lib/pdf-edit";
import { embedOcrTextLayer, joinOcrPages } from "./logic";

describe("pdf-ocr logic", () => {
  it("embeds an invisible searchable text layer onto PDF pages", async () => {
    const pdf = await newPdf();
    pdf.addPage([595, 842]);
    const original = await pdf.save();
    const searchable = await embedOcrTextLayer(original, [
      [{ text: "Contrato de Servicios 2026", x: 0.1, y: 0.12, width: 0.45, height: 0.03 }],
    ]);
    expect(searchable.byteLength).toBeGreaterThan(original.byteLength);
    expect(new TextDecoder("latin1").decode(searchable.slice(0, 5))).toBe("%PDF-");
  });

  it("joins recognized pages cleanly", () => {
    expect(joinOcrPages(["Solo una página"], (n) => `Página ${n}`)).toBe("Solo una página");
    expect(joinOcrPages(["Uno", "Dos"], (n) => `Página ${n}`)).toContain("--- Página 2 ---\nDos");
  });
});
