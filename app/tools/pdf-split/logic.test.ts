import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { pagesIn, parseRanges, partName, quickPages, rangesOf, rangeText, splitPdf, splitPlan } from "./logic";

async function pdfWithPages(widths: number[]) {
  const document = await PDFDocument.create();
  for (const width of widths) document.addPage([width, 400]);
  return document.save();
}

async function widthsOf(bytes: Uint8Array) {
  const document = await PDFDocument.load(bytes);
  return document.getPages().map((page) => page.getWidth());
}

describe("parseRanges", () => {
  it("reads pages and ranges in the order they were written", () => {
    expect(parseRanges("1-3, 5, 8-10", 10)).toEqual({
      ok: true,
      ranges: [
        { from: 1, to: 3 },
        { from: 5, to: 5 },
        { from: 8, to: 10 },
      ],
    });
    expect(parseRanges("7, 2", 10)).toEqual({ ok: true, ranges: [{ from: 7, to: 7 }, { from: 2, to: 2 }] });
  });

  it("forgives spaces, other dashes, semicolons and stray commas", () => {
    const expected = { ok: true, ranges: [{ from: 1, to: 3 }, { from: 5, to: 5 }] };
    expect(parseRanges("  1 - 3 ,5 ", 10)).toEqual(expected);
    expect(parseRanges("1–3, 5", 10)).toEqual(expected);
    expect(parseRanges("1—3; 5", 10)).toEqual(expected);
    expect(parseRanges("1−3 5", 10)).toEqual(expected);
    expect(parseRanges("1-3, 5,", 10)).toEqual(expected);
    expect(parseRanges(",1-3,, 5", 10)).toEqual(expected);
  });

  it("runs an open range to the last page or from the first one", () => {
    expect(parseRanges("5-", 10)).toEqual({ ok: true, ranges: [{ from: 5, to: 10 }] });
    expect(parseRanges("8 -", 8)).toEqual({ ok: true, ranges: [{ from: 8, to: 8 }] });
    expect(parseRanges("-3", 10)).toEqual({ ok: true, ranges: [{ from: 1, to: 3 }] });
  });

  it("says when there is nothing to read", () => {
    expect(parseRanges("", 10)).toEqual({ ok: false, problem: { kind: "empty" } });
    expect(parseRanges(" , ; ", 10)).toEqual({ ok: false, problem: { kind: "empty" } });
  });

  it("points at the first part it cannot read", () => {
    expect(parseRanges("1-3, abc", 10)).toEqual({ ok: false, problem: { kind: "unreadable", text: "abc" } });
    expect(parseRanges("1-3-5", 10)).toEqual({ ok: false, problem: { kind: "unreadable", text: "1-3-5" } });
    expect(parseRanges("2, -", 10)).toEqual({ ok: false, problem: { kind: "unreadable", text: "-" } });
    expect(parseRanges("1.5", 10)).toEqual({ ok: false, problem: { kind: "unreadable", text: "1.5" } });
  });

  it("refuses pages the PDF does not have", () => {
    expect(parseRanges("1-3, 12", 10)).toEqual({ ok: false, problem: { kind: "missing", page: 12 } });
    expect(parseRanges("8-12", 10)).toEqual({ ok: false, problem: { kind: "missing", page: 12 } });
    expect(parseRanges("11-", 10)).toEqual({ ok: false, problem: { kind: "missing", page: 11 } });
    expect(parseRanges("0-2", 10)).toEqual({ ok: false, problem: { kind: "missing", page: 0 } });
  });

  it("refuses a range written backwards", () => {
    expect(parseRanges("5-3", 10)).toEqual({ ok: false, problem: { kind: "reversed", from: 5, to: 3 } });
  });
});

describe("splitPlan", () => {
  const ranges = [
    { from: 1, to: 3 },
    { from: 5, to: 5 },
  ];

  it("puts the chosen pages in one PDF, or one PDF per range", () => {
    expect(splitPlan("ranges", ranges, false, 6)).toEqual([ranges]);
    expect(splitPlan("ranges", ranges, true, 6)).toEqual([[ranges[0]], [ranges[1]]]);
    expect(pagesIn(ranges)).toEqual([1, 2, 3, 5]);
  });

  it("makes one PDF per page", () => {
    expect(splitPlan("each", [], false, 3)).toEqual([
      [{ from: 1, to: 1 }],
      [{ from: 2, to: 2 }],
      [{ from: 3, to: 3 }],
    ]);
  });
});

describe("partName", () => {
  const words = { page: "página", pages: "páginas", chosen: "páginas elegidas" };

  it("names each part after the file and its pages", () => {
    expect(partName("Contrato.pdf", [{ from: 1, to: 3 }], words)).toBe("Contrato (páginas 1-3).pdf");
    expect(partName("Contrato.pdf", [{ from: 5, to: 5 }], words)).toBe("Contrato (página 5).pdf");
    expect(partName("Contrato.pdf", [{ from: 1, to: 3 }, { from: 5, to: 5 }], words)).toBe(
      "Contrato (páginas 1-3, 5).pdf",
    );
  });

  it("keeps the name short when many ranges were chosen", () => {
    const many = Array.from({ length: 20 }, (_, index) => ({ from: index * 3 + 1, to: index * 3 + 1 }));
    expect(partName("Contrato.pdf", many, words)).toBe("Contrato (páginas elegidas).pdf");
  });
});

describe("splitPdf", () => {
  it("copies the chosen pages in order into each part", async () => {
    const source = await pdfWithPages([100, 110, 120, 130, 140]);
    const parts = await splitPdf(source, [
      [{ from: 2, to: 3 }],
      [
        { from: 5, to: 5 },
        { from: 1, to: 1 },
      ],
    ]);
    expect(await Promise.all(parts.map(widthsOf))).toEqual([[110, 120], [140, 100]]);
  });

  it("makes one PDF for every page", async () => {
    const source = await pdfWithPages([100, 110, 120]);
    const parts = await splitPdf(source, splitPlan("each", [], false, 3));
    expect(await Promise.all(parts.map(widthsOf))).toEqual([[100], [110], [120]]);
  });

  it("refuses a file that is not a PDF", async () => {
    await expect(splitPdf(new TextEncoder().encode("hola"), [[{ from: 1, to: 1 }]])).rejects.toThrow();
  });
});

describe("rangesOf", () => {
  it("joins neighbouring pages into ranges", () => {
    expect(rangesOf([5, 1, 2, 3, 8, 9])).toEqual([
      { from: 1, to: 3 },
      { from: 5, to: 5 },
      { from: 8, to: 9 },
    ]);
  });

  it("ignores repeated pages", () => {
    expect(rangeText(rangesOf([2, 2, 3]))).toBe("2-3");
  });
});

describe("quickPages", () => {
  it("picks odd and even pages", () => {
    expect(quickPages("odd", 5)).toEqual([1, 3, 5]);
    expect(quickPages("even", 5)).toEqual([2, 4]);
    expect(quickPages("all", 3)).toEqual([1, 2, 3]);
    expect(quickPages("none", 3)).toEqual([]);
  });
});
