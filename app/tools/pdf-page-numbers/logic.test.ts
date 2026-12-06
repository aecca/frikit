import { degrees, PDFDocument, StandardFonts } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { addPageNumbers, numberAnchor, numberHeight, numbering, numberMargin, numberSize, placeNumber } from "./logic";

type PageSpec = { angle?: number; crop?: [number, number, number, number] };

async function pdfWith(pages: PageSpec[]) {
  const document = await PDFDocument.create();
  for (const spec of pages) {
    const page = document.addPage([600, 800]);
    if (spec.angle) page.setRotation(degrees(spec.angle));
    if (spec.crop) page.setCropBox(...spec.crop);
  }
  return document.save();
}

async function shownLabels(bytes: Uint8Array) {
  const task = getDocument({ data: bytes, verbosity: 0 });
  const pdf = await task.promise;
  const labels = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const page = await pdf.getPage(number);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    for (const item of content.items) {
      if (!("str" in item) || !item.str) continue;
      const [a, b, , , e, f]: number[] = item.transform;
      const scale = Math.hypot(a, b);
      const [startX, startY] = viewport.convertToViewportPoint(e, f);
      const [endX, endY] = viewport.convertToViewportPoint(e + (a / scale) * item.width, f + (b / scale) * item.width);
      labels.push({ page: number, text: item.str, startX, startY, endX, endY, width: viewport.width, height: viewport.height });
    }
  }
  await task.destroy();
  return labels;
}

const ofTotal = (number: number, total: number) => `${number} de ${total}`;

describe("numbering", () => {
  it("numbers the chosen pages in order from the start number, and the total is the last number", () => {
    const all = numbering([0, 1, 2, 3], 1);
    expect([...all.order]).toEqual([[0, 1], [1, 2], [2, 3], [3, 4]]);
    expect(all.last).toBe(4);
    expect(numbering([3, 0, 1, 1], 3)).toEqual({ order: new Map([[0, 3], [1, 4], [3, 5]]), count: 3, last: 5 });
  });

  it("leaves the cover out: the next page gets the start number and the total counts what is numbered", () => {
    expect(numbering([1, 2, 3], 1).last).toBe(3);
    expect(numbering([1, 2, 3], 5).order.get(1)).toBe(5);
    expect(numbering([], 1)).toEqual({ order: new Map(), count: 0, last: 0 });
  });
});

describe("number placement", () => {
  it("keeps half an inch from the edge, less on tiny pages", () => {
    expect(numberMargin({ width: 595.28, height: 841.89 })).toBe(36);
    expect(numberMargin({ width: 200, height: 100 })).toBe(10);
  });

  it("maps the spot to page space for each rotation", () => {
    const box = { x: 40, y: 50, width: 500, height: 700 };
    expect(placeNumber(box, 0, 20, "bottom", "center")).toEqual({ x: 280, y: 86, rotation: 0 });
    expect(placeNumber(box, 90, 20, "bottom", "center")).toEqual({ x: 504, y: 390, rotation: 90 });
    expect(placeNumber(box, 180, 20, "bottom", "center")).toEqual({ x: 300, y: 714, rotation: 180 });
    expect(placeNumber(box, 270, 20, "bottom", "center")).toEqual({ x: 76, y: 410, rotation: 270 });
  });

  it("anchors the label where the preview draws it", () => {
    const page = { width: 600, height: 800 };
    expect(numberAnchor(page, "bottom", "left")).toEqual({ x: 36, y: 36 });
    expect(numberAnchor(page, "top", "center")).toEqual({ x: 300, y: 800 - 36 - numberHeight });
    expect(numberAnchor(page, "top", "right")).toEqual({ x: 564, y: 800 - 36 - numberHeight });
  });

  it("uses the cap height of the font it writes with", async () => {
    const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    expect(font.heightAtSize(numberSize, { descender: false })).toBeCloseTo(numberHeight, 5);
  });
});

describe("addPageNumbers", () => {
  it("writes the expected numbers when the cover is skipped and the start changes", async () => {
    const source = await pdfWith([{}, {}, {}]);
    const numbered = await addPageNumbers(source, { place: "bottom", align: "center", start: 5, pages: [1, 2], label: ofTotal });
    expect((await shownLabels(numbered)).map(({ page, text }) => ({ page, text }))).toEqual([
      { page: 2, text: "5 de 6" },
      { page: 3, text: "6 de 6" },
    ]);
  });

  it("numbers only the chosen pages, one after another", async () => {
    const source = await pdfWith([{}, {}, {}, {}, {}]);
    const numbered = await addPageNumbers(source, { place: "bottom", align: "center", start: 1, pages: [4, 0, 2, 9], label: ofTotal });
    expect((await shownLabels(numbered)).map(({ page, text }) => ({ page, text }))).toEqual([
      { page: 1, text: "1 de 3" },
      { page: 3, text: "2 de 3" },
      { page: 5, text: "3 de 3" },
    ]);
  });

  it("puts the number upright at the bottom center of every rotated or cropped page", async () => {
    const crop: [number, number, number, number] = [40, 50, 500, 700];
    const source = await pdfWith([{ crop }, { angle: 90, crop }, { angle: 180, crop }, { angle: 270, crop }, {}]);
    const numbered = await addPageNumbers(source, { place: "bottom", align: "center", start: 1, pages: [0, 1, 2, 3, 4], label: ofTotal });
    const labels = await shownLabels(numbered);
    expect(labels.map((label) => [label.width, label.height])).toEqual([
      [500, 700],
      [700, 500],
      [500, 700],
      [700, 500],
      [600, 800],
    ]);
    for (const label of labels) {
      expect(label.endX).toBeGreaterThan(label.startX);
      expect(label.endY).toBeCloseTo(label.startY, 3);
      expect(label.startY).toBeCloseTo(label.height - 36, 3);
      expect((label.startX + label.endX) / 2).toBeCloseTo(label.width / 2, 3);
    }
  });

  it("puts the number at the top right, under the edge, on rotated pages too", async () => {
    const source = await pdfWith([{}, { angle: 90 }, { angle: 270, crop: [40, 50, 500, 700] }]);
    const numbered = await addPageNumbers(source, { place: "top", align: "right", start: 1, pages: [0, 1, 2], label: ofTotal });
    const labels = await shownLabels(numbered);
    expect(labels.map((label) => label.text)).toEqual(["1 de 3", "2 de 3", "3 de 3"]);
    for (const label of labels) {
      expect(label.endY).toBeCloseTo(label.startY, 3);
      expect(label.startY).toBeCloseTo(36 + 7.18, 3);
      expect(label.endX).toBeCloseTo(label.width - 36, 3);
    }
  });

  it("refuses a file that is not a PDF", async () => {
    await expect(
      addPageNumbers(new TextEncoder().encode("hola"), { place: "bottom", align: "center", start: 1, pages: [0], label: ofTotal }),
    ).rejects.toThrow();
  });
});
