import * as mupdf from "mupdf";
import {
  beginText,
  degrees,
  endText,
  moveText,
  PDFArray,
  PDFBool,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  type PDFObject,
  PDFOperator,
  PDFOperatorNames,
  PDFRef,
  PDFStream,
  PDFString,
  setFontAndSize,
  StandardFonts,
} from "pdf-lib";
import { describe, expect, it } from "vitest";
import { redactPdf } from "~/lib/mupdf/redact";
import { extractText } from "~/lib/mupdf/text";
import { baselineOf, lineHeight } from "./fonts";
import {
  type Annotation,
  clampCrop,
  emptyMeta,
  exportEditedPdf,
  needsRedaction,
  type PageItem,
  readPdfMeta,
  type TextAnnotation,
  visualToPdf,
  zeroCrop,
} from "./logic";

const pixel = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function base(index: number, rest: Partial<PageItem> = {}): PageItem {
  return { id: `p${index}`, source: { kind: "base", pageIndex: index }, rotation: 0, crop: zeroCrop, ...rest };
}

function inspect<T>(bytes: Uint8Array, read: (document: mupdf.PDFDocument) => T) {
  const document = mupdf.Document.openDocument(bytes, "application/pdf").asPDF();
  if (!document) throw new Error("not a PDF");
  try {
    return read(document);
  } finally {
    document.destroy();
  }
}

function walk(bytes: Uint8Array, index: number, options: string, walker: Parameters<mupdf.StructuredText["walk"]>[0]) {
  inspect(bytes, (document) => {
    const text = document.loadPage(index).toStructuredText(options);
    text.walk(walker);
    text.destroy();
  });
}

function origins(bytes: Uint8Array, index = 0) {
  const found: mupdf.Point[] = [];
  walk(bytes, index, "preserve-whitespace", { onChar: (_char, origin) => found.push(origin) });
  return found;
}

function glyphs(bytes: Uint8Array, index = 0) {
  const found: { char: string; x: number; y: number; font: string }[] = [];
  walk(bytes, index, "preserve-whitespace", { onChar: (char, origin, font) => found.push({ char, x: origin[0], y: origin[1], font: font.getName() }) });
  return found;
}

function note(id: string, x: number, y: number, text: string, look: Partial<TextAnnotation> = {}): TextAnnotation {
  return { id, kind: "text", pageId: "p0", x, y, text, size: 20, color: "#111111", cover: false, font: "sans", bold: false, italic: false, align: "left", ...look };
}

function paths(bytes: Uint8Array, index = 0) {
  const strokes: mupdf.Rect[] = [];
  let fills = 0;
  const device = new mupdf.Device({
    fillPath: () => {
      fills += 1;
    },
    strokePath: (path, stroke, ctm) => {
      strokes.push(path.getBounds(stroke, ctm));
    },
  });
  inspect(bytes, (document) => document.loadPage(index).runPageContents(device, mupdf.Matrix.identity));
  device.close();
  return { strokes, fills };
}

function images(bytes: Uint8Array, index = 0) {
  const found: mupdf.Rect[] = [];
  walk(bytes, index, "preserve-images", { onImageBlock: (bbox) => found.push(bbox) });
  return found;
}

function colorAt(bytes: Uint8Array, x: number, y: number, index = 0) {
  return inspect(bytes, (document) => {
    const pixmap = document.loadPage(index).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
    const at = (Math.round(y) * pixmap.getWidth() + Math.round(x)) * 3;
    return Array.from(pixmap.getPixels().slice(at, at + 3));
  });
}

function darkIn(bytes: Uint8Array, area: number[], index = 0) {
  return inspect(bytes, (document) => {
    const pixmap = document.loadPage(index).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
    const pixels = pixmap.getPixels();
    const width = pixmap.getWidth();
    let dark = 0;
    for (let y = area[1]; y < area[3]; y += 1) {
      for (let x = area[0]; x < area[2]; x += 1) {
        const at = (y * width + x) * 3;
        if (pixels[at] + pixels[at + 1] + pixels[at + 2] < 384) dark += 1;
      }
    }
    return dark;
  });
}

function expectRect(found: number[] | undefined, expected: number[], slack: number) {
  expect(found).toBeDefined();
  found?.forEach((value, index) => expect(Math.abs(value - expected[index])).toBeLessThanOrEqual(slack));
}

async function plainPdf(rotation = 0) {
  const doc = await PDFDocument.create();
  doc.addPage([600, 800]).setRotation(degrees(rotation));
  return doc.save();
}

async function secretPdf(rotation = 0) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([600, 800]);
  page.setRotation(degrees(rotation));
  page.drawText("Secreto 123", { x: 50, y: 700, size: 16, font });
  page.drawText("Publico 456", { x: 50, y: 600, size: 16, font });
  doc.addPage([600, 800]).drawText("Otra pagina", { x: 50, y: 700, size: 16, font });
  return doc.save();
}

async function taggedPdf() {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const context = doc.context;
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const root = context.nextRef();
  const outlines = context.nextRef();
  const pages = [0, 1, 2].map(() => doc.addPage([600, 800]));
  const paragraphs = pages.map((page, index) => {
    const key = page.node.newFontDictionary("F1", font.ref);
    page.node.set(PDFName.of("StructParents"), PDFNumber.of(index));
    page.pushOperators(
      PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [PDFName.of("P"), "<</MCID 0>>"]),
      beginText(),
      setFontAndSize(key, 14),
      moveText(50, 700),
      PDFOperator.of(PDFOperatorNames.ShowText, [PDFString.of(`Pagina ${index + 1} contenido`)]),
      endText(),
      PDFOperator.of(PDFOperatorNames.EndMarkedContent),
    );
    return context.register(context.obj({ Type: "StructElem", S: "P", P: root, Pg: page.ref, K: 0 }));
  });
  const site = context.register(
    context.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: [50, 650, 200, 670],
      Border: [0, 0, 0],
      StructParent: 3,
      A: { Type: "Action", S: "URI", URI: PDFString.of("https://example.com/informe") },
    }),
  );
  const jump = context.register(context.obj({ Type: "Annot", Subtype: "Link", Rect: [50, 620, 200, 640], Border: [0, 0, 0], Dest: PDFString.of("capitulo-dos") }));
  pages[0].node.addAnnot(site);
  pages[0].node.addAnnot(jump);
  const link = context.register(context.obj({ Type: "StructElem", S: "Link", P: root, Pg: pages[0].ref, K: [context.obj({ Type: "OBJR", Obj: site, Pg: pages[0].ref })] }));
  context.assign(
    root,
    context.obj({
      Type: "StructTreeRoot",
      K: [...paragraphs, link],
      ParentTree: { Nums: [0, [paragraphs[0]], 1, [paragraphs[1]], 2, [paragraphs[2]], 3, link] },
      ParentTreeNextKey: 4,
    }),
  );
  const titles = ["Uno", "Dos", "Tres"];
  const items = titles.map(() => context.nextRef());
  items.forEach((ref, index) => {
    const entry = context.obj({ Title: PDFHexString.fromText(titles[index]), Parent: outlines, Dest: [pages[index].ref, "XYZ", null, null, null] });
    if (index > 0) entry.set(PDFName.of("Prev"), items[index - 1]);
    if (index < items.length - 1) entry.set(PDFName.of("Next"), items[index + 1]);
    context.assign(ref, entry);
  });
  context.assign(outlines, context.obj({ Type: "Outlines", First: items[0], Last: items[2], Count: 3 }));
  doc.catalog.set(PDFName.of("Outlines"), outlines);
  doc.catalog.set(PDFName.of("StructTreeRoot"), root);
  doc.catalog.set(PDFName.of("MarkInfo"), context.obj({ Marked: true }));
  doc.catalog.set(PDFName.of("Lang"), PDFString.of("es-PE"));
  doc.catalog.set(PDFName.of("Names"), context.obj({ Dests: { Names: [PDFString.of("capitulo-dos"), [pages[1].ref, "Fit"]] } }));
  doc.catalog.set(PDFName.of("OpenAction"), context.obj([pages[1].ref, "Fit"]));
  const xmp = context.stream('<x:xmpmeta xmlns:x="adobe:ns:meta/"/>', { Type: "Metadata", Subtype: "XML" });
  doc.catalog.set(PDFName.of("Metadata"), context.register(xmp));
  await doc.attach(new TextEncoder().encode("a,b\n1,2\n"), "datos.csv", { mimeType: "text/csv" });
  doc.setTitle("Informe");
  doc.setAuthor("Ana");
  doc.setCreator("Writer");
  doc.setProducer("Engine");
  return doc.save();
}

function outlineOf(bytes: Uint8Array) {
  return inspect(bytes, (document) => (document.loadOutline() ?? []).map((item) => `${item.title}:${item.page}`));
}

function links(bytes: Uint8Array, index = 0) {
  return inspect(bytes, (document) => document.loadPage(index).getLinks().map((link) => link.getURI()));
}

function attachments(bytes: Uint8Array) {
  return inspect(bytes, (document) => Object.keys(document.getEmbeddedFiles()));
}

function holds(bytes: Uint8Array, needle: string) {
  return inspect(bytes, (document) => {
    for (let number = 1; number < document.countObjects(); number += 1) {
      const object = document.newIndirect(number);
      if (object.isStream() && object.readStream().asString().includes(needle)) return true;
    }
    return false;
  });
}

async function catalogOf(bytes: Uint8Array) {
  return (await PDFDocument.load(bytes, { updateMetadata: false })).catalog;
}

async function structure(bytes: Uint8Array) {
  const root = (await catalogOf(bytes)).lookup(PDFName.of("StructTreeRoot"), PDFDict);
  const nums = root.lookup(PDFName.of("ParentTree"), PDFDict).lookup(PDFName.of("Nums"), PDFArray);
  return {
    kids: root.lookup(PDFName.of("K"), PDFArray).size(),
    keys: nums.asArray().flatMap((item, index) => (index % 2 === 0 ? [String(item)] : [])),
  };
}

async function destinations(bytes: Uint8Array) {
  const names = (await catalogOf(bytes))
    .lookupMaybe(PDFName.of("Names"), PDFDict)
    ?.lookupMaybe(PDFName.of("Dests"), PDFDict)
    ?.lookupMaybe(PDFName.of("Names"), PDFArray);
  return (names?.asArray() ?? []).flatMap((item, index) => (index % 2 === 0 && item instanceof PDFString ? [item.decodeText()] : []));
}

async function missingRefs(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const missing = new Set<string>();
  const pending: PDFObject[] = doc.context.enumerateIndirectObjects().map(([, object]) => object);
  for (let item = pending.pop(); item; item = pending.pop()) {
    if (item instanceof PDFRef) {
      if (!doc.context.lookup(item)) missing.add(item.toString());
    } else if (item instanceof PDFArray) pending.push(...item.asArray());
    else if (item instanceof PDFStream) pending.push(item.dict);
    else if (item instanceof PDFDict) pending.push(...item.values());
  }
  return [...missing];
}

describe("pdf-editor export", () => {
  it("inserts blank pages, rotates, crops, and draws vector annotations", async () => {
    const pages: PageItem[] = [
      base(0, { rotation: 90, crop: { top: 20, right: 10, bottom: 20, left: 10 } }),
      { id: "blank", source: { kind: "blank", width: 595, height: 842 }, rotation: 0, crop: zeroCrop },
    ];
    const annotations: Annotation[] = [
      { id: "a1", kind: "text", pageId: "p0", x: 0.1, y: 0.1, text: "Updated note", size: 14, color: "#111111", cover: true, font: "sans", bold: false, italic: false, align: "left" },
      { id: "a2", kind: "highlight", pageId: "blank", x: 0.1, y: 0.2, width: 0.4, height: 0.05, color: "#fde047" },
      { id: "a3", kind: "rect", pageId: "blank", x: 0.2, y: 0.4, width: 0.3, height: 0.2, color: "#dc2626", fill: null, stroke: 2 },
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
    const bytes = await exportEditedPdf({ baseBytes: await secretPdf(), pages, annotations, meta: emptyMeta });
    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBe(2);
    expect(loaded.getPage(0).getRotation().angle).toBe(90);
    const crop = loaded.getPage(0).getCropBox();
    expect(Math.round(crop.width)).toBe(560);
    expect(Math.round(crop.height)).toBe(780);
    expect(paths(bytes, 1)).toMatchObject({ fills: 1, strokes: expect.arrayContaining([expect.any(Array), expect.any(Array)]) });
  });

  it("clamps crop margins so a valid visible area always remains", () => {
    expect(clampCrop({ top: 500, right: 500, bottom: 500, left: 500 }, 200, 300)).toEqual({
      top: 264,
      right: 0,
      bottom: 0,
      left: 164,
    });
  });

  it("maps the top-left corner of the page as shown to PDF space for every rotation", () => {
    const box = { x: 0, y: 0, width: 600, height: 800 };
    expect(visualToPdf(0, 0, box, 0)).toEqual({ x: 0, y: 800 });
    expect(visualToPdf(1, 1, box, 0)).toEqual({ x: 600, y: 0 });
    expect(visualToPdf(0, 0, box, 90)).toEqual({ x: 0, y: 0 });
    expect(visualToPdf(1, 0, box, 90)).toEqual({ x: 0, y: 800 });
    expect(visualToPdf(0, 0, box, 180)).toEqual({ x: 600, y: 0 });
    expect(visualToPdf(0, 0, box, 270)).toEqual({ x: 600, y: 800 });
    expect(visualToPdf(1, 0, box, 270)).toEqual({ x: 600, y: 0 });
  });

  it.each([
    { own: 0, turn: 0, width: 600, height: 800 },
    { own: 0, turn: 90, width: 800, height: 600 },
    { own: 0, turn: 180, width: 600, height: 800 },
    { own: 0, turn: 270, width: 800, height: 600 },
    { own: 90, turn: 0, width: 800, height: 600 },
    { own: 270, turn: 180, width: 800, height: 600 },
  ])("draws text, boxes and images where they are shown (page at $own°, turned $turn°)", async ({ own, turn, width, height }) => {
    const bytes = await exportEditedPdf({
      baseBytes: await plainPdf(own),
      pages: [base(0, { rotation: turn })],
      annotations: [
        { id: "t", kind: "text", pageId: "p0", x: 0.1, y: 0.1, text: "Marca", size: 20, color: "#111111", cover: false, font: "sans", bold: false, italic: false, align: "left" },
        { id: "r", kind: "rect", pageId: "p0", x: 0.5, y: 0.6, width: 0.2, height: 0.1, color: "#dc2626", fill: null, stroke: 2 },
        { id: "e", kind: "ellipse", pageId: "p0", x: 0.1, y: 0.6, width: 0.3, height: 0.2, color: "#dc2626", fill: null, stroke: 2 },
        { id: "l", kind: "line", pageId: "p0", from: { x: 0.6, y: 0.2 }, to: { x: 0.9, y: 0.2 }, color: "#111111", stroke: 2 },
        { id: "i", kind: "image", pageId: "p0", x: 0.2, y: 0.3, width: 0.25, height: 0.1, dataUrl: pixel, mime: "image/png" },
      ],
      meta: emptyMeta,
    });
    const [first, second] = origins(bytes);
    expect(first[0]).toBeCloseTo(0.1 * width, 0);
    expect(first[1]).toBeCloseTo(0.1 * height + baselineOf("sans") * 20, 0);
    expect(second[0]).toBeGreaterThan(first[0]);
    expect(second[1]).toBeCloseTo(first[1], 1);
    const [rect, ellipse, line] = paths(bytes).strokes;
    expectRect(rect, [0.5 * width, 0.6 * height, 0.7 * width, 0.7 * height], 1.5);
    expectRect(ellipse, [0.1 * width, 0.6 * height, 0.4 * width, 0.8 * height], 1.5);
    expectRect(line, [0.6 * width, 0.2 * height, 0.9 * width, 0.2 * height], 1.5);
    expectRect(images(bytes)[0], [0.2 * width, 0.3 * height, 0.45 * width, 0.4 * height], 0.5);
  });

  it("places items on the whole page and crops afterwards", async () => {
    const plain = await exportEditedPdf({
      baseBytes: await plainPdf(),
      pages: [base(0, { crop: { top: 100, right: 0, bottom: 0, left: 100 } })],
      annotations: [{ id: "t", kind: "text", pageId: "p0", x: 0.5, y: 0.5, text: "Marca", size: 20, color: "#111111", cover: false, font: "sans", bold: false, italic: false, align: "left" }],
      meta: emptyMeta,
    });
    expect((await PDFDocument.load(plain)).getPage(0).getCropBox()).toEqual({ x: 100, y: 0, width: 500, height: 700 });
    expect(origins(plain)[0][0]).toBeCloseTo(200, 0);
    expect(origins(plain)[0][1]).toBeCloseTo(400 - 100 + baselineOf("sans") * 20, 0);

    const turned = await exportEditedPdf({
      baseBytes: await plainPdf(),
      pages: [base(0, { rotation: 90, crop: { top: 50, right: 0, bottom: 0, left: 30 } })],
      annotations: [{ id: "t", kind: "text", pageId: "p0", x: 0.5, y: 0.5, text: "Marca", size: 20, color: "#111111", cover: false, font: "sans", bold: false, italic: false, align: "left" }],
      meta: emptyMeta,
    });
    expect((await PDFDocument.load(turned)).getPage(0).getCropBox()).toEqual({ x: 50, y: 30, width: 550, height: 770 });
    expect(origins(turned)[0][0]).toBeCloseTo(370, 0);
    expect(origins(turned)[0][1]).toBeCloseTo(300 - 50 + baselineOf("sans") * 20, 0);
  });

  it("writes text in the chosen font, style and alignment", async () => {
    const helvetica = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    const bytes = await exportEditedPdf({
      baseBytes: await plainPdf(),
      pages: [base(0)],
      annotations: [
        note("serif", 0.1, 0.05, "S", { font: "serif", bold: true }),
        note("mono", 0.1, 0.15, "M", { font: "mono", italic: true }),
        note("right", 0.1, 0.3, "ab\nabcdef", { align: "right" }),
        note("center", 0.1, 0.6, "ab\nabcdef", { align: "center" }),
      ],
      meta: emptyMeta,
    });
    const found = glyphs(bytes);
    expect(found[0]).toMatchObject({ char: "S", font: "Times-Bold" });
    expect(found[1]).toMatchObject({ char: "M", font: "Courier-Oblique" });
    const starts = found.filter((glyph) => glyph.char === "a");
    const gap = helvetica.widthOfTextAtSize("cdef", 20);
    expect(starts[0].x - starts[1].x).toBeCloseTo(gap, 1);
    expect(starts[1].x).toBeCloseTo(60, 1);
    expect(starts[1].y - starts[0].y).toBeCloseTo(20 * lineHeight, 1);
    expect(starts[2].x - starts[3].x).toBeCloseTo(gap / 2, 1);
  });

  it("draws shapes, arrows, marks and signatures and only hides what is under a whiteout", async () => {
    const bytes = await exportEditedPdf({
      baseBytes: await secretPdf(),
      pages: [base(0)],
      annotations: [
        { id: "w", kind: "whiteout", pageId: "p0", x: 40 / 600, y: 0.1, width: 110 / 600, height: 30 / 800, color: "#ffffff" },
        { id: "e", kind: "ellipse", pageId: "p0", x: 0.5, y: 0.3, width: 0.3, height: 0.1, color: "#dc2626", fill: "#fde047", stroke: 2 },
        { id: "a", kind: "arrow", pageId: "p0", from: { x: 0.1, y: 0.5 }, to: { x: 0.5, y: 0.5 }, color: "#2563eb", stroke: 4 },
        { id: "c", kind: "mark", pageId: "p0", mark: "check", x: 0.1, y: 0.6, width: 0.04, height: 0.03, color: "#111111" },
        { id: "x", kind: "mark", pageId: "p0", mark: "cross", x: 0.2, y: 0.6, width: 0.04, height: 0.03, color: "#111111" },
        { id: "d", kind: "mark", pageId: "p0", mark: "dot", x: 0.3, y: 0.6, width: 0.04, height: 0.03, color: "#111111" },
        { id: "s", kind: "image", pageId: "p0", x: 0.5, y: 0.8, width: 0.3, height: 0.05, dataUrl: pixel, mime: "image/png", signature: true },
      ],
      meta: emptyMeta,
    });
    const [text] = await extractText(bytes);
    expect(text).toContain("Secreto 123");
    expect(darkIn(await secretPdf(), [40, 80, 150, 110])).toBeGreaterThan(50);
    expect(darkIn(bytes, [40, 80, 150, 110])).toBe(0);
    expect(colorAt(bytes, 0.65 * 600, 0.35 * 800)).toEqual([253, 224, 71]);
    const { strokes, fills } = paths(bytes);
    expect(strokes).toHaveLength(5);
    expect(fills).toBe(4);
    expectRect(strokes[0], [0.5 * 600, 0.3 * 800, 0.8 * 600, 0.4 * 800], 1.5);
    expect(darkIn(bytes, [0.1 * 600, 0.6 * 800, 0.14 * 600, 0.63 * 800])).toBeGreaterThan(10);
    expect(darkIn(bytes, [0.3 * 600, 0.6 * 800, 0.34 * 600, 0.63 * 800])).toBeGreaterThan(10);
    expectRect(images(bytes)[0], [0.5 * 600, 0.8 * 800, 0.8 * 600, 0.85 * 800], 0.5);
  });

  it("appends pages from extra PDF sources and embeds image annotations", async () => {
    const extraDoc = await PDFDocument.create();
    extraDoc.addPage([500, 700]).drawText("Appended page", { x: 40, y: 600, size: 14 });
    const bytes = await exportEditedPdf({
      baseBytes: await secretPdf(),
      extraSources: [await extraDoc.save()],
      pages: [base(0), { id: "x0", source: { kind: "base", sourceIndex: 1, pageIndex: 0 }, rotation: 0, crop: zeroCrop }],
      annotations: [
        { id: "img1", kind: "image", pageId: "x0", x: 0.2, y: 0.2, width: 0.3, height: 0.2, dataUrl: pixel, mime: "image/png" },
        { id: "note", kind: "text", pageId: "x0", x: 0.1, y: 0.1, text: "Signed", size: 12, color: "#111111", cover: false, font: "sans", bold: false, italic: false, align: "left" },
        { id: "img2", kind: "image", pageId: "x0", x: 0.5, y: 0.6, width: 0.2, height: 0.1, dataUrl: pixel, mime: "image/png" },
      ],
      meta: emptyMeta,
    });
    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBe(2);
    expect(Math.round(loaded.getPage(1).getWidth())).toBe(500);
    expect(Math.round(loaded.getPage(1).getHeight())).toBe(700);
    expect(images(bytes, 1)).toHaveLength(2);
    const [, appended] = await extractText(bytes);
    expect(appended).toContain("Appended page");
    expect(appended).toContain("Signed");
  });
});

describe("pdf-editor redaction", () => {
  const covering: Annotation = { id: "r", kind: "redact", pageId: "p0", x: 40 / 600, y: 0.1, width: 110 / 600, height: 30 / 800, color: "#000000" };

  it("removes what is under the box and keeps the rest of the page as text", async () => {
    const bytes = await exportEditedPdf({ baseBytes: await secretPdf(), pages: [base(0), base(1)], annotations: [covering], meta: emptyMeta, redact: redactPdf });
    const [first, second] = await extractText(bytes);
    expect(first).not.toContain("Secreto");
    expect(first).not.toContain("123");
    expect(first).toContain("Publico 456");
    expect(second).toContain("Otra pagina");
    expect(images(bytes)).toEqual([]);
    expect(colorAt(bytes, 95, 95)).toEqual([0, 0, 0]);
  });

  it("redacts the spot shown on turned pages", async () => {
    const turned = await exportEditedPdf({
      baseBytes: await secretPdf(),
      pages: [base(0, { rotation: 90 })],
      annotations: [{ ...covering, x: 0.86, y: 0.07, width: 0.04, height: 0.17 }],
      meta: emptyMeta,
      redact: redactPdf,
    });
    const [text] = await extractText(turned);
    expect(text).not.toContain("Secreto");
    expect(text).toContain("Publico 456");

    const straightened = await exportEditedPdf({ baseBytes: await secretPdf(270), pages: [base(0, { rotation: 90 })], annotations: [covering], meta: emptyMeta, redact: redactPdf });
    const [kept] = await extractText(straightened);
    expect(kept).not.toContain("Secreto");
    expect(kept).toContain("Publico 456");
  });

  it("needs the PDF engine only for pages that come from a file", async () => {
    const blank: PageItem = { id: "b", source: { kind: "blank", width: 400, height: 400 }, rotation: 0, crop: zeroCrop };
    const onBlank: Annotation = { ...covering, pageId: "b", x: 0.25, y: 0.25, width: 0.5, height: 0.5 };
    expect(needsRedaction([base(0)], [covering])).toBe(true);
    expect(needsRedaction([base(0), blank], [onBlank])).toBe(false);
    await expect(exportEditedPdf({ baseBytes: await secretPdf(), pages: [base(0)], annotations: [covering], meta: emptyMeta })).rejects.toThrow(
      "Redaction needs the PDF engine",
    );
    const bytes = await exportEditedPdf({ baseBytes: await secretPdf(), pages: [base(0), blank], annotations: [onBlank], meta: emptyMeta });
    expect(colorAt(bytes, 200, 200, 1)).toEqual([0, 0, 0]);
  });
});

describe("pdf-editor keeps the document", () => {
  it("keeps outline, tags, links, language, attachments and metadata", async () => {
    const original = await taggedPdf();
    const bytes = await exportEditedPdf({
      baseBytes: original,
      pages: [base(0), base(1), base(2)],
      annotations: [{ id: "t", kind: "text", pageId: "p0", x: 0.1, y: 0.5, text: "Nota", size: 12, color: "#111111", cover: false, font: "sans", bold: false, italic: false, align: "left" }],
      meta: await readPdfMeta(original),
    });
    expect(outlineOf(bytes)).toEqual(["Uno:0", "Dos:1", "Tres:2"]);
    expect(await structure(bytes)).toEqual({ kids: 4, keys: ["0", "1", "2", "3"] });
    expect(await destinations(bytes)).toEqual(["capitulo-dos"]);
    expect(links(bytes)).toHaveLength(2);
    expect(attachments(bytes)).toEqual(["datos.csv"]);
    const catalog = await catalogOf(bytes);
    expect(catalog.lookup(PDFName.of("Lang"), PDFString).decodeText()).toBe("es-PE");
    expect(catalog.lookup(PDFName.of("MarkInfo"), PDFDict).get(PDFName.of("Marked"))).toBe(PDFBool.True);
    expect(catalog.has(PDFName.of("Metadata"))).toBe(true);
    expect(catalog.has(PDFName.of("OpenAction"))).toBe(true);
    expect(inspect(bytes, (document) => [document.getMetaData("info:Creator"), document.getMetaData("info:Producer")])).toEqual(["Writer", "Engine"]);
    const [first] = await extractText(bytes);
    expect(first).toContain("Pagina 1 contenido");
    expect(first).toContain("Nota");
    expect(await missingRefs(bytes)).toEqual([]);
  });

  it("drops what pointed to deleted pages and keeps the rest", async () => {
    const original = await taggedPdf();
    expect(holds(original, "Pagina 2 contenido")).toBe(true);
    const bytes = await exportEditedPdf({ baseBytes: original, pages: [base(0), base(2)], annotations: [], meta: await readPdfMeta(original) });
    expect(outlineOf(bytes)).toEqual(["Uno:0", "Tres:1"]);
    expect(await structure(bytes)).toEqual({ kids: 3, keys: ["0", "2", "3"] });
    expect(await destinations(bytes)).toEqual([]);
    expect(links(bytes)).toEqual(["https://example.com/informe"]);
    expect(attachments(bytes)).toEqual(["datos.csv"]);
    expect((await catalogOf(bytes)).has(PDFName.of("OpenAction"))).toBe(false);
    expect(holds(bytes, "Pagina 2 contenido")).toBe(false);
    expect(await missingRefs(bytes)).toEqual([]);
  });

  it("follows reordered pages", async () => {
    const original = await taggedPdf();
    const bytes = await exportEditedPdf({ baseBytes: original, pages: [base(2), base(0), base(1)], annotations: [], meta: await readPdfMeta(original) });
    expect(outlineOf(bytes)).toEqual(["Uno:1", "Dos:2", "Tres:0"]);
    expect(await structure(bytes)).toEqual({ kids: 4, keys: ["0", "1", "2", "3"] });
    const texts = await extractText(bytes);
    expect(texts.map((text) => text.trim())).toEqual(["Pagina 3 contenido", "Pagina 1 contenido", "Pagina 2 contenido"]);
    expect(await missingRefs(bytes)).toEqual([]);
  });

  it("rewrites metadata only when it changed", async () => {
    const original = await taggedPdf();
    const meta = await readPdfMeta(original);
    expect(meta).toEqual({ title: "Informe", author: "Ana", subject: "", keywords: "" });
    const pages = [base(0), base(1), base(2)];
    const renamed = await exportEditedPdf({ baseBytes: original, pages, annotations: [], meta: { ...meta, title: "Informe final", keywords: "uno, dos" } });
    expect(await readPdfMeta(renamed)).toEqual({ title: "Informe final", author: "Ana", subject: "", keywords: "uno, dos" });
    expect(inspect(renamed, (document) => [document.getMetaData("info:Creator"), document.getMetaData("info:Producer")])).toEqual(["Writer", "Engine"]);
    expect((await catalogOf(renamed)).has(PDFName.of("Metadata"))).toBe(false);
    const cleared = await exportEditedPdf({ baseBytes: original, pages, annotations: [], meta: emptyMeta });
    expect(await readPdfMeta(cleared)).toEqual(emptyMeta);
    expect(inspect(cleared, (document) => document.getMetaData("info:Producer"))).toBeFalsy();
    expect((await catalogOf(cleared)).has(PDFName.of("Metadata"))).toBe(false);
  });
});
