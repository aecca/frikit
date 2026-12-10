import { PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { formatBookNumber } from "~/lib/xlsx";
import { readStyledBook } from "./book";
import { layoutBook, type Options, papers, type Texts } from "./layout";
import { layoutPdf } from "./pdf";
import { budgetXlsx } from "./sample";

const texts: Texts = { locale: "es-PE", booleans: { true: "VERDADERO", false: "FALSO" }, page: (number, total) => `Página ${number} de ${total}` };

const options: Options = {
  sheets: [0, 1],
  paper: "a4",
  orientation: "auto",
  fit: "width",
  margins: "normal",
  gridlines: "file",
  titles: true,
  headings: false,
  area: true,
  hidden: false,
  numbers: true,
};

async function pageTexts(bytes: Uint8Array) {
  const pdf = await getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  const pages: string[] = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const content = await (await pdf.getPage(number)).getTextContent();
    pages.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
  }
  return pages;
}

describe("layoutPdf", () => {
  it("writes the sample budget as a PDF with selectable text and its logo", async () => {
    const book = readStyledBook(budgetXlsx());
    const layout = layoutBook(book, options, texts);
    const done: number[] = [];
    const bytes = await layoutPdf(layout, book.images, (count) => {
      done.push(count);
    });
    expect(done).toEqual([1, 2]);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPages().map((page) => [page.getWidth(), page.getHeight()])).toEqual([[...papers.a4], [papers.a4[1], papers.a4[0]]]);
    const [budget, schedule] = await pageTexts(bytes);
    expect(budget).toContain("Remodelación del local de Barranco");
    expect(budget).toContain(formatBookNumber(54256.4, '"S/ "#,##0.00', "es-PE"));
    expect(budget).toContain("Página 1 de 2");
    expect(schedule).toContain("Cronograma de obra");
    expect(schedule).toContain("Página 2 de 2");
    expect(new TextDecoder("latin1").decode(bytes)).toContain("/Subtype /Image");
  });
});
