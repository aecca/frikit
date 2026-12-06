import { PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  clampCrop,
  emptyMeta,
  exportEditedPdf,
  readPdfFormFields,
  readPdfMeta,
  visualToPdf,
  zeroCrop,
  type Annotation,
  type PageItem,
} from "./logic";

async function makeBasePdf() {
  const doc = await PDFDocument.create();
  doc.setTitle("Original");
  doc.setAuthor("Alice");
  const p1 = doc.addPage([600, 800]);
  p1.drawText("Secret line", { x: 50, y: 700, size: 16 });
  doc.addPage([600, 800]);
  return doc.save();
}

describe("pdf-editor logic", () => {
  it("reads and updates/clears PDF metadata", async () => {
    const base = await makeBasePdf();
    expect(await readPdfMeta(base)).toMatchObject({ title: "Original", author: "Alice" });

    const pages: PageItem[] = [{ id: "p1", source: { kind: "base", pageIndex: 0 }, rotation: 0, crop: zeroCrop }];
    const edited = await exportEditedPdf({
      baseBytes: base,
      pages,
      annotations: [],
      meta: { title: "Clean Report", author: "", subject: "Audit", keywords: "pdf, local" },
    });
    const meta = await readPdfMeta(edited);
    expect(meta.title).toBe("Clean Report");
    expect(meta.author).toBe("");
    expect(meta.subject).toBe("Audit");
  });

  it("inserts blank pages, rotates, crops, and draws vector annotations", async () => {
    const base = await makeBasePdf();
    const pages: PageItem[] = [
      { id: "p1", source: { kind: "base", pageIndex: 0 }, rotation: 90, crop: { top: 20, right: 10, bottom: 20, left: 10 } },
      { id: "blank", source: { kind: "blank", width: 595, height: 842 }, rotation: 0, crop: zeroCrop },
    ];
    const annotations: Annotation[] = [
      { id: "a1", kind: "text", pageId: "p1", x: 0.1, y: 0.1, text: "Updated note", size: 14, color: "#111111", cover: true },
      { id: "a2", kind: "highlight", pageId: "blank", x: 0.1, y: 0.2, width: 0.4, height: 0.05, color: "#fde047" },
      { id: "a3", kind: "rect", pageId: "blank", x: 0.2, y: 0.4, width: 0.3, height: 0.2, color: "#dc2626" },
      {
        id: "a4",
        kind: "draw",
        pageId: "blank",
        points: [
          { x: 0.1, y: 0.8 },
          { x: 0.5, y: 0.85 },
        ],
        color: "#2563eb",
        strokeWidth: 2,
      },
    ];

    const bytes = await exportEditedPdf({ baseBytes: base, pages, annotations, meta: emptyMeta });
    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBe(2);
    expect(loaded.getPage(0).getRotation().angle).toBe(90);
    const crop = loaded.getPage(0).getCropBox();
    expect(Math.round(crop.width)).toBe(560);
    expect(Math.round(crop.height)).toBe(780);
  });

  it("clamps crop margins so a valid visible area always remains", () => {
    expect(clampCrop({ top: 500, right: 500, bottom: 500, left: 500 }, 200, 300)).toEqual({
      top: 264,
      right: 0,
      bottom: 0,
      left: 164,
    });
  });

  it("maps visual corners to PDF space across all rotations", () => {
    const box = { x: 0, y: 0, width: 600, height: 800 };
    expect(visualToPdf(0, 0, box, 0)).toEqual({ x: 0, y: 800 });
    expect(visualToPdf(1, 1, box, 0)).toEqual({ x: 600, y: 0 });
    expect(visualToPdf(0, 0, box, 90)).toEqual({ x: 600, y: 800 });
    expect(visualToPdf(0, 0, box, 180)).toEqual({ x: 600, y: 0 });
    expect(visualToPdf(0, 0, box, 270)).toEqual({ x: 0, y: 0 });
  });

  it("calls flattenPage callback for pages containing destructive redactions", async () => {
    const base = await makeBasePdf();
    const tinyJpeg = Uint8Array.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
      0xff, 0xdb, 0x00, 0x43, 0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09, 0x09, 0x08, 0x0a, 0x0c,
      0x14, 0x0d, 0x0c, 0x0b, 0x0b, 0x0c, 0x19, 0x12, 0x13, 0x0f, 0x14, 0x1d, 0x1a, 0x1f, 0x1e, 0x1d, 0x1a, 0x1c, 0x1c, 0x20,
      0x24, 0x2e, 0x27, 0x20, 0x22, 0x2c, 0x23, 0x1c, 0x1c, 0x28, 0x37, 0x29, 0x2c, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1f, 0x27,
      0x39, 0x3d, 0x38, 0x32, 0x3c, 0x2e, 0x33, 0x34, 0x32, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01,
      0x11, 0x00, 0xff, 0xc4, 0x00, 0x14, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x08, 0xff, 0xc4, 0x00, 0x14, 0x10, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x37, 0xff, 0xd9,
    ]);
    let flattened = 0;
    const bytes = await exportEditedPdf({
      baseBytes: base,
      pages: [{ id: "p1", source: { kind: "base", pageIndex: 0 }, rotation: 0, crop: zeroCrop }],
      annotations: [{ id: "r1", kind: "redact", pageId: "p1", x: 0.05, y: 0.05, width: 0.3, height: 0.1, color: "#000000" }],
      meta: emptyMeta,
      flattenPage: async () => {
        flattened += 1;
        return { jpegBytes: tinyJpeg, width: 600, height: 800 };
      },
    });
    expect(flattened).toBe(1);
    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBe(1);
    expect(new TextDecoder("latin1").decode(bytes)).not.toContain("Secret line");
  });

  it("appends pages from extra PDF sources and embeds image annotations", async () => {
    const base = await makeBasePdf();
    const extraDoc = await PDFDocument.create();
    extraDoc.addPage([500, 700]).drawText("Appended page", { x: 40, y: 600, size: 14 });
    const extra = await extraDoc.save();

    const tinyPngDataUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

    const bytes = await exportEditedPdf({
      baseBytes: base,
      extraSources: [extra],
      pages: [
        { id: "p1", source: { kind: "base", sourceIndex: 0, pageIndex: 0 }, rotation: 0, crop: zeroCrop },
        { id: "p2", source: { kind: "base", sourceIndex: 1, pageIndex: 0 }, rotation: 0, crop: zeroCrop },
      ],
      annotations: [
        {
          id: "img1",
          kind: "image",
          pageId: "p2",
          x: 0.2,
          y: 0.2,
          width: 0.3,
          height: 0.2,
          dataUrl: tinyPngDataUrl,
          mime: "image/png",
        },
        { id: "note", kind: "text", pageId: "p2", x: 0.1, y: 0.1, text: "Signed", size: 12, color: "#111111", cover: false },
        { id: "img2", kind: "image", pageId: "p2", x: 0.5, y: 0.6, width: 0.2, height: 0.1, dataUrl: tinyPngDataUrl, mime: "image/png" },
      ],
      meta: emptyMeta,
    });
    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBe(2);
    expect(Math.round(loaded.getPage(1).getWidth())).toBe(500);
    expect(Math.round(loaded.getPage(1).getHeight())).toBe(700);
    const images = loaded.getPage(1).node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict);
    expect(images?.keys()).toHaveLength(2);
  });

  it("reads, fills, preserves, and flattens native AcroForm PDF fields", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const form = doc.getForm();
    const fullName = form.createTextField("razon_social");
    fullName.setText("Inicial");
    fullName.addToPage(page, { x: 50, y: 700, width: 220, height: 24 });
    const accepted = form.createCheckBox("acepto");
    accepted.addToPage(page, { x: 50, y: 660, width: 16, height: 16 });
    const country = form.createDropdown("pais");
    country.addOptions(["PE", "MX", "CO"]);
    country.select("PE");
    country.addToPage(page, { x: 50, y: 610, width: 120, height: 24 });
    const base = await doc.save();

    const detected = await readPdfFormFields(base);
    expect(detected).toEqual([
      { name: "razon_social", kind: "text", value: "Inicial", multiline: false },
      { name: "acepto", kind: "checkbox", checked: false },
      { name: "pais", kind: "select", value: "PE", options: ["PE", "MX", "CO"] },
    ]);

    const pages: PageItem[] = [{ id: "p1", source: { kind: "base", pageIndex: 0 }, rotation: 0, crop: zeroCrop }];
    const fillable = await exportEditedPdf({
      baseBytes: base,
      pages,
      annotations: [],
      meta: emptyMeta,
      formValues: { razon_social: "ACME SAC", acepto: true, pais: "MX" },
      flattenForm: false,
    });
    expect(await readPdfFormFields(fillable)).toEqual([
      { name: "razon_social", kind: "text", value: "ACME SAC", multiline: false },
      { name: "acepto", kind: "checkbox", checked: true },
      { name: "pais", kind: "select", value: "MX", options: ["PE", "MX", "CO"] },
    ]);

    const flattened = await exportEditedPdf({
      baseBytes: base,
      pages,
      annotations: [],
      meta: emptyMeta,
      formValues: { razon_social: "ACME SAC", acepto: true, pais: "CO" },
      flattenForm: true,
    });
    expect(await readPdfFormFields(flattened)).toEqual([]);
  });
});
