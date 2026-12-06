import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { mergePdfs } from "./logic";

async function pdfWithPages(widths: number[]) {
  const document = await PDFDocument.create();
  for (const width of widths) document.addPage([width, 400]);
  return document.save();
}

describe("mergePdfs", () => {
  it("keeps every page, in the order of the files", async () => {
    const merged = await PDFDocument.load(await mergePdfs([await pdfWithPages([100, 110]), await pdfWithPages([200])]));
    expect(merged.getPages().map((page) => page.getWidth())).toEqual([100, 110, 200]);
  });

  it("refuses a file that is not a PDF", async () => {
    await expect(mergePdfs([new TextEncoder().encode("hola")])).rejects.toThrow();
  });
});
