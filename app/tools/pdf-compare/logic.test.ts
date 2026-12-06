import type { PDFDocumentProxy } from "pdfjs-dist";
import { describe, expect, it } from "vitest";
import { comparePdfPages, extractDocumentPagesText, joinTextItems } from "./logic";

describe("pdf-compare logic", () => {
  it("reconstructs readable lines from PDF text content items", () => {
    const text = joinTextItems([
      { str: "Contrato", transform: [1, 0, 0, 1, 50, 750] },
      { str: "2026", transform: [1, 0, 0, 1, 110, 750] },
      { str: "Monto: $1,200", transform: [1, 0, 0, 1, 50, 720], hasEOL: true },
      { str: "Firma final", transform: [1, 0, 0, 1, 50, 680] },
    ]);
    expect(text).toBe("Contrato 2026\nMonto: $1,200\nFirma final");
  });

  it("reports identical PDFs with zero changed pages", () => {
    const result = comparePdfPages(["Página uno\nTotal 100", "Página dos"], ["Página uno\nTotal 100", "Página dos"]);
    expect(result.pageCount).toBe(2);
    expect(result.changedPages).toEqual([]);
    expect(result.totalAdded).toBe(0);
    expect(result.totalRemoved).toBe(0);
    expect(result.pages.every((page) => page.status === "same")).toBe(true);
  });

  it("identifies changed wording and extra pages across versions", () => {
    const result = comparePdfPages(
      ["Precio: 100 soles", "Sin cambios"],
      ["Precio: 120 soles", "Sin cambios", "Anexo nuevo"],
    );
    expect(result.pageCount).toBe(3);
    expect(result.changedPages).toEqual([0, 2]);
    expect(result.pages[0].status).toBe("changed");
    expect(result.pages[0].comparison.removed).toBe(1);
    expect(result.pages[0].comparison.added).toBe(1);
    expect(result.pages[1].status).toBe("same");
    expect(result.pages[2].status).toBe("onlyRight");
    expect(result.totalAdded).toBeGreaterThanOrEqual(3);
  });

  it("reads page text in page order, one page at a time", async () => {
    let running = 0;
    let most = 0;
    const document = {
      numPages: 3,
      getPage: async (number: number) => {
        running += 1;
        most = Math.max(most, running);
        await new Promise((resolve) => setTimeout(resolve, 4 - number));
        return {
          getTextContent: async () => {
            running -= 1;
            return { items: [{ str: `Página ${number}`, hasEOL: true }] };
          },
        };
      },
    } as unknown as PDFDocumentProxy;

    expect(await extractDocumentPagesText(document)).toEqual(["Página 1", "Página 2", "Página 3"]);
    expect(most).toBe(1);
  });
});
