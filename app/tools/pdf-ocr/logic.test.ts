import { degrees, PDFDocument, StandardFonts } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { composeSpans, type Line, normalizeLines, type OcrBox } from "~/lib/ocr/engine";
import { newPdf } from "~/lib/pdf-edit";
import { correctBoxes, embedOcrTextLayer, hasOwnText, joinOcrPages, ownText, type TextPiece, textRects, uncovered } from "./logic";

function line(text: string, left: number, top: number, width: number, height = 20): Line {
  return {
    text,
    box: [
      [left, top],
      [left + width, top],
      [left + width, top + height],
      [left, top + height],
    ],
  };
}

function scan(lines: Line[]) {
  const { text, spans } = composeSpans(lines);
  return { text, boxes: normalizeLines(lines, 1000, 1000, spans) };
}

const receipt = [line("Total: 100", 40, 40, 160), line("Gracias por su compra", 40, 400, 330)];
const address = [line("Dirección: Av. Ejército 1020", 40, 40, 420), line("Arequlpa, Perú", 40, 70, 220)];
const hyphenated = [line("la municipalidad confirmó la inaugu-", 0, 0, 360), line("ración del metro en marzo.", 0, 30, 260)];

async function readPages(bytes: Uint8Array) {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const pdf = await task.promise;
  const pages: { pieces: TextPiece[]; viewport: { transform: number[]; width: number; height: number } }[] = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const page = await pdf.getPage(number);
    const content = await page.getTextContent();
    const pieces = content.items.flatMap((item) => ("str" in item ? [item] : []));
    pages.push({ pieces, viewport: page.getViewport({ scale: 1 }) });
  }
  await task.destroy();
  return pages;
}

describe("correctBoxes", () => {
  it("keeps the boxes as they are when nothing changed", () => {
    const { text, boxes } = scan(address);
    expect(correctBoxes(text, text, boxes)).toEqual({ boxes, unplaced: 0 });
  });

  it("puts a corrected word back on its own line", () => {
    const { text, boxes } = scan(address);
    const result = correctBoxes(text, text.replace("Arequlpa", "Arequipa"), boxes);
    expect(result.boxes.map((box) => box.text)).toEqual(["Dirección: Av. Ejército 1020", "Arequipa, Perú"]);
    expect(result.boxes[1]).toMatchObject({ x: boxes[1].x, y: boxes[1].y, width: boxes[1].width });
    expect(result.unplaced).toBe(0);
  });

  it("adds what was typed at the end of a line to that line", () => {
    const { text, boxes } = scan(receipt);
    const result = correctBoxes(text, text.replace("100", "100,00 €"), boxes);
    expect(result.boxes.map((box) => box.text)).toEqual(["Total: 100,00 €", "Gracias por su compra"]);
    expect(result.unplaced).toBe(0);
  });

  it("counts a new line that has no place on the page", () => {
    const { text, boxes } = scan(receipt);
    const result = correctBoxes(text, text.replace("\n\n", "\n\nPagado en efectivo\n\n"), boxes);
    expect(result.boxes.map((box) => box.text)).toEqual(["Total: 100", "Gracias por su compra"]);
    expect(result.unplaced).toBe(1);
  });

  it("counts a line added before the first one", () => {
    const { text, boxes } = scan(receipt);
    expect(correctBoxes(text, `Boleta 0042\n${text}`, boxes).unplaced).toBe(1);
  });

  it("empties a line that was deleted", () => {
    const { text, boxes } = scan(receipt);
    const result = correctBoxes(text, "Total: 100", boxes);
    expect(result.boxes.map((box) => box.text)).toEqual(["Total: 100", ""]);
    expect(result.unplaced).toBe(0);
  });

  it("keeps the hyphen of a word split across lines", () => {
    const { text, boxes } = scan(hyphenated);
    const result = correctBoxes(text, text.replace("marzo", "abril"), boxes);
    expect(result.boxes.map((box) => box.text)).toEqual(["la municipalidad confirmó la inaugu-", "ración del metro en abril."]);
  });

  it("drops the hyphen when the split word is gone", () => {
    const { text, boxes } = scan(hyphenated);
    const result = correctBoxes(text, text.replace(" inauguración", ""), boxes);
    expect(result.boxes.map((box) => box.text)).toEqual(["la municipalidad confirmó la", "del metro en marzo."]);
  });

  it("leaves boxes without a place in the text alone", () => {
    const loose: OcrBox = { text: "Sello", x: 0.7, y: 0.1, width: 0.1, height: 0.03 };
    const { text, boxes } = scan(receipt);
    const result = correctBoxes(text, text.replace("Gracias", "Muchas gracias"), [...boxes, loose]);
    expect(result.boxes.map((box) => box.text)).toEqual(["Total: 100", "Muchas gracias por su compra", "Sello"]);
  });
});

describe("own text", () => {
  it("joins the text pieces of a page line by line", () => {
    expect(
      ownText([
        { str: "Contrato de alquiler", hasEOL: true },
        { str: "Entre las partes ", hasEOL: true },
        { str: "", hasEOL: true },
        { str: "", hasEOL: true },
        { str: "Cláusula primera", hasEOL: false },
      ]),
    ).toBe("Contrato de alquiler\nEntre las partes\n\nCláusula primera");
  });

  it("only treats a page as text when it has enough of it", () => {
    expect(hasOwnText("Página 1 de 3")).toBe(false);
    expect(hasOwnText("a b ".repeat(99))).toBe(false);
    expect(hasOwnText("ab ".repeat(100))).toBe(true);
  });

  it("finds where a page already has text and keeps OCR away from it", async () => {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    pdf.addPage([600, 800]).drawText("Expediente 2026-0193", { x: 60, y: 740, size: 20, font });
    const turned = pdf.addPage([600, 800]);
    turned.setRotation(degrees(90));
    turned.drawText("Expediente 2026-0193", { x: 60, y: 740, size: 20, font });
    const [plain, rotated] = await readPages(await pdf.save());

    const [stamp] = textRects(plain.pieces, plain.viewport);
    expect(stamp.x).toBeCloseTo(60 / 600, 2);
    expect(stamp.y + stamp.height).toBeCloseTo(60 / 800, 2);
    expect(stamp.height).toBeGreaterThan(15 / 800);

    const over: OcrBox = { text: "Expediente 2026-0193", x: stamp.x, y: stamp.y, width: stamp.width, height: stamp.height };
    const elsewhere: OcrBox = { text: "Firma", x: 0.6, y: 0.8, width: 0.2, height: 0.04 };
    expect(uncovered([over, elsewhere], [stamp])).toEqual([elsewhere]);

    const [sideways] = textRects(rotated.pieces, rotated.viewport);
    expect(sideways.width).toBeLessThan(sideways.height);
  });
});

describe("embedOcrTextLayer", () => {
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

  it("keeps the euro sign and the rest of WinAnsi in the text layer", async () => {
    const pdf = await newPdf();
    pdf.addPage([595, 842]);
    const searchable = await embedOcrTextLayer(await pdf.save(), [
      [
        { text: "Total: 45,00 € — “pagado”", x: 0.1, y: 0.1, width: 0.6, height: 0.03 },
        { text: "Señor Güemes… Œuvre ™", x: 0.1, y: 0.2, width: 0.6, height: 0.03 },
      ],
    ]);
    const [page] = await readPages(searchable);
    expect(page.pieces.map((piece) => piece.str)).toEqual(["Total: 45,00 € — “pagado”", "Señor Güemes… Œuvre ™"]);
  });

  it("lands the text where the box is, also on turned pages", async () => {
    const pdf = await newPdf();
    for (const angle of [0, 90, 180, 270]) pdf.addPage([600, 800]).setRotation(degrees(angle));
    const box: OcrBox = { text: "Recibido conforme", x: 0.2, y: 0.3, width: 0.3, height: 0.04 };
    const pages = await readPages(await embedOcrTextLayer(await pdf.save(), [[box], [box], [box], [box]]));
    expect(pages).toHaveLength(4);
    for (const page of pages) {
      const rects = textRects(page.pieces, page.viewport);
      expect(rects).toHaveLength(1);
      expect(uncovered([box], rects)).toEqual([]);
    }
  });

  it("leaves pages without boxes untouched", async () => {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    pdf.addPage([600, 800]).drawText("Ya tenía texto", { x: 60, y: 700, size: 14, font });
    pdf.addPage([600, 800]);
    const pages = await readPages(
      await embedOcrTextLayer(await pdf.save(), [undefined, [{ text: "Escaneada", x: 0.1, y: 0.1, width: 0.3, height: 0.03 }]]),
    );
    expect(pages.map((page) => page.pieces.map((piece) => piece.str))).toEqual([["Ya tenía texto"], ["Escaneada"]]);
  });
});

describe("joinOcrPages", () => {
  it("joins recognized pages cleanly", () => {
    expect(joinOcrPages(["Solo una página"], (n) => `Página ${n}`)).toBe("Solo una página");
    expect(joinOcrPages(["Uno", "Dos"], (n) => `Página ${n}`)).toContain("--- Página 2 ---\nDos");
  });
});
