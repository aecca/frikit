import * as mupdf from "mupdf";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PDFArray, PDFBool, PDFDict, PDFDocument, PDFName, PDFNull, StandardFonts } from "pdf-lib";
import type { EngineReply, EngineRequest } from "./mupdf/types";
import {
  copyPagesWithLinks,
  editProblem,
  loadPdf,
  newPdf,
  normalizeRotation,
  PdfLoadError,
  pdfName,
  problemOf,
  shownSize,
  visibleBox,
} from "./pdf-edit";

const encrypted = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj
3 0 obj << /Filter /Standard /V 1 /R 2 /O <00> /U <00> /P -4 >> endobj
trailer << /Root 1 0 R /Encrypt 3 0 R /Size 4 >>
%%EOF`;

describe("loadPdf", () => {
  it("tells a protected PDF from a broken file", async () => {
    await expect(loadPdf(new TextEncoder().encode(encrypted))).rejects.toThrow(PdfLoadError);
    expect(problemOf(await loadPdf(new TextEncoder().encode(encrypted)).catch((error) => error))).toBe("protected");
    expect(problemOf(await loadPdf(new TextEncoder().encode("hola")).catch((error) => error))).toBe("broken");
  });
});

class InlineEngine {
  onmessage: ((event: { data: EngineReply }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  constructor() {
    queueMicrotask(() => this.onmessage?.({ data: { type: "ready" } }));
  }

  postMessage(request: EngineRequest) {
    void import("./mupdf/jobs").then(({ handleJob }) => handleJob(request, (message) => this.onmessage?.({ data: message })));
  }

  terminate() {}
}

async function contract() {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  document.addPage([300, 300]).drawText("Contrato de alquiler", { x: 40, y: 200, size: 14, font });
  document.addPage([300, 300]);
  return document.save();
}

function lock(data: Uint8Array, options: Record<string, string>) {
  const document = mupdf.Document.openDocument(data, "application/pdf").asPDF();
  if (!document) throw new Error("not a PDF");
  const saved = document.saveToBuffer(options).asUint8Array().slice();
  document.destroy();
  return saved;
}

function firstPageText(data: Uint8Array) {
  const document = mupdf.Document.openDocument(data, "application/pdf");
  const text = document.loadPage(0).toStructuredText("").asText();
  document.destroy();
  return text;
}

describe("loadPdf with a lock", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("opens a PDF that only limits printing or copying, whatever its encryption", async () => {
    vi.stubGlobal("Worker", InlineEngine);
    const plain = await contract();
    for (const encrypt of ["rc4-40", "rc4-128", "aes-128", "aes-256"]) {
      const opened = await loadPdf(lock(plain, { encrypt, "owner-password": "dueño-2026", permissions: "-3904" }));
      expect(opened.getPageCount()).toBe(2);
      const output = await newPdf();
      for (const page of await copyPagesWithLinks(output, opened, [0, 1])) output.addPage(page);
      expect(firstPageText(await output.save())).toContain("Contrato de alquiler");
    }
  });

  it("still asks for the password when the PDF needs one to open", async () => {
    vi.stubGlobal("Worker", InlineEngine);
    const locked = lock(await contract(), { encrypt: "aes-256", "user-password": "Lima2026", "owner-password": "Lima2026" });
    expect(problemOf(await loadPdf(locked).catch((error) => error))).toBe("protected");
  });
});

describe("editProblem", () => {
  it("says why a file can't be edited, or nothing when it can", async () => {
    expect(await editProblem(new TextEncoder().encode("hola"))).toBe("broken");
    expect(await editProblem(new TextEncoder().encode(encrypted))).toBe("protected");
    const document = await PDFDocument.create();
    document.addPage([100, 100]);
    expect(await editProblem(await document.save())).toBeUndefined();
  });
});

describe("normalizeRotation", () => {
  it("keeps 0, 90, 180 or 270", () => {
    expect([0, 90, 180, 270, 360, 450, -90, -270].map(normalizeRotation)).toEqual([0, 90, 180, 270, 0, 90, 270, 90]);
    expect(normalizeRotation(45)).toBe(0);
  });
});

describe("page geometry", () => {
  it("uses the part of the CropBox that lies on the MediaBox", () => {
    const media = { x: 0, y: 0, width: 600, height: 800 };
    expect(visibleBox(media, { x: 40, y: 50, width: 500, height: 700 })).toEqual({ x: 40, y: 50, width: 500, height: 700 });
    expect(visibleBox(media, { x: -20, y: 100, width: 900, height: 900 })).toEqual({ x: 0, y: 100, width: 600, height: 700 });
    expect(visibleBox(media, { x: 600, y: 800, width: -100, height: -200 })).toEqual({ x: 500, y: 600, width: 100, height: 200 });
    expect(visibleBox(media, { x: 700, y: 0, width: 50, height: 50 })).toEqual(media);
  });

  it("swaps width and height on pages turned a quarter", () => {
    expect(shownSize({ x: 0, y: 0, width: 500, height: 700 }, 90)).toEqual({ width: 700, height: 500 });
    expect(shownSize({ x: 0, y: 0, width: 500, height: 700 }, -180)).toEqual({ width: 500, height: 700 });
  });
});

describe("pdfName", () => {
  it("names the result after the file", () => {
    expect(pdfName("contrato.pdf", "ordenado")).toBe("contrato-ordenado.pdf");
    expect(pdfName("informe.final.PDF", "organized")).toBe("informe.final-organized.pdf");
    expect(pdfName("sin extension", "rotated")).toBe("sin extension-rotated.pdf");
  });
});

async function bookWithLink() {
  const document = await PDFDocument.create();
  const pages = [100, 200, 300].map((width) => document.addPage([width, 400]));
  const link = document.context.register(
    document.context.obj({ Type: "Annot", Subtype: "Link", Rect: [0, 0, 50, 50], Dest: [pages[2].ref, "Fit"], P: pages[0].ref }),
  );
  pages[0].node.set(PDFName.of("Annots"), document.context.obj([link]));
  return loadPdf(await document.save());
}

async function copied(source: PDFDocument, indices: number[]) {
  const output = await newPdf();
  for (const page of await copyPagesWithLinks(output, source, indices)) output.addPage(page);
  const document = await PDFDocument.load(await output.save());
  const pageObjects = document.context
    .enumerateIndirectObjects()
    .filter(([, object]) => object instanceof PDFDict && object.get(PDFName.of("Type")) === PDFName.of("Page")).length;
  const link = document.getPage(0).node.Annots()?.lookup(0, PDFDict);
  return {
    document,
    pageObjects,
    widths: document.getPages().map((page) => page.getWidth()),
    target: link?.lookup(PDFName.of("Dest"), PDFArray).get(0),
    owner: link?.get(PDFName.of("P")),
  };
}

describe("copyPagesWithLinks", () => {
  it("keeps internal links pointing at the copied page, without a hidden second copy", async () => {
    const result = await copied(await bookWithLink(), [0, 1, 2]);
    expect(result.widths).toEqual([100, 200, 300]);
    expect(result.pageObjects).toBe(3);
    expect(result.target).toBe(result.document.getPage(2).ref);
    expect(result.owner).toBe(result.document.getPage(0).ref);
  });

  it("does not drag along a page that was left out", async () => {
    const result = await copied(await bookWithLink(), [0]);
    expect(result.pageObjects).toBe(1);
    expect(result.target).toBe(PDFNull);
  });

  it("keeps the form fields of the copied pages working, with their values", async () => {
    const source = await PDFDocument.create();
    const page = source.addPage([400, 400]);
    const form = source.getForm();
    const name = form.createTextField("nombre");
    name.addToPage(page, { x: 40, y: 300, width: 300, height: 24 });
    name.setText("Ana Torres Vega");
    const agree = form.createCheckBox("acepto");
    agree.addToPage(page, { x: 40, y: 250, width: 16, height: 16 });
    agree.check();
    form.acroForm.dict.set(PDFName.of("NeedAppearances"), PDFBool.True);
    const loaded = await PDFDocument.load(await source.save());
    const output = await newPdf();
    for (const copy of await copyPagesWithLinks(output, loaded, [0])) output.addPage(copy);
    const fields = (await PDFDocument.load(await output.save())).getForm();
    expect(fields.getFields().map((field) => field.getName())).toEqual(["nombre", "acepto"]);
    expect(fields.getTextField("nombre").getText()).toBe("Ana Torres Vega");
    expect(fields.getCheckBox("acepto").isChecked()).toBe(true);
    expect(fields.acroForm.dict.get(PDFName.of("NeedAppearances"))).toBe(PDFBool.True);
  });

  it("can copy several parts from the same document", async () => {
    const source = await bookWithLink();
    const first = await copied(source, [0]);
    const second = await copied(source, [2, 0]);
    expect(first.pageObjects).toBe(1);
    expect(second.widths).toEqual([300, 100]);
    expect(second.pageObjects).toBe(2);
    expect(second.document.getPage(1).node.Annots()?.lookup(0, PDFDict).lookup(PDFName.of("Dest"), PDFArray).get(0)).toBe(
      second.document.getPage(0).ref,
    );
  });
});
