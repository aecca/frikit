import { describe, expect, it } from "vitest";
import {
  addAnnotation,
  copyOf,
  currentOutcome,
  defaultStyle,
  type Doc,
  dropEmpty,
  finishShape,
  growShape,
  initialDoc,
  insertPageAfter,
  newImage,
  newMark,
  newShape,
  newSignature,
  removeAnnotation,
  removePage,
  resized,
  resizedImage,
  restyle,
  restyled,
  shifted,
  sizedText,
  sourcePages,
  textAt,
} from "./document";
import { upgraded } from "./draft";
import {
  type Annotation,
  type BoxAnnotation,
  type DrawAnnotation,
  type FrameAnnotation,
  type ImageAnnotation,
  type LineAnnotation,
  type TextAnnotation,
  zeroCrop,
} from "./logic";

const sheet = { width: 600, height: 800 };
const edit = { area: { x: 0.1, y: 0.1, width: 0.3, height: 0.02 }, background: "#ffffff", paint: false, similar: true };

function rounded(annotation: Annotation) {
  const round = (value: number) => Number(value.toFixed(4));
  switch (annotation.kind) {
    case "draw":
      return annotation.points.map((point) => [round(point.x), round(point.y)]);
    case "line":
    case "arrow":
      return [annotation.from, annotation.to].map((point) => [round(point.x), round(point.y)]);
    case "text":
      return [round(annotation.x), round(annotation.y), annotation.size];
    default:
      return [round(annotation.x), round(annotation.y), round(annotation.width), round(annotation.height)];
  }
}

const encoded = { dataUrl: "data:image/png;base64,", mime: "image/png", width: 400, height: 100 } as const;
const note: TextAnnotation = {
  id: "t",
  kind: "text",
  pageId: "p",
  x: 0.1,
  y: 0.1,
  text: "Hola",
  size: 14,
  color: "#111111",
  cover: false,
  font: "sans",
  bold: false,
  italic: false,
  align: "left",
};

const sizes = [
  { width: 600, height: 800 },
  { width: 600, height: 800 },
];

function withNote(doc: Doc): Doc {
  const frame: Annotation = { id: "n1", kind: "rect", pageId: "base-1", x: 0.1, y: 0.1, width: 0.2, height: 0.2, color: "#111111", fill: null, stroke: 2 };
  return addAnnotation(frame)(doc);
}

describe("pdf-editor document", () => {
  it("starts with one page item per source page", () => {
    const doc = initialDoc(sizes);
    expect(doc.pages.map((page) => page.id)).toEqual(["base-0", "base-1"]);
    expect(doc.meta).toBeNull();
  });

  it("removes a page with its annotations and keeps the last page", () => {
    const doc = withNote(initialDoc(sizes));
    const removed = removePage("base-1")(doc);
    expect(removed.pages.map((page) => page.id)).toEqual(["base-0"]);
    expect(removed.annotations).toEqual([]);
    expect(removePage("base-0")(removed)).toBe(removed);
  });

  it("inserts a page after the given one and numbers added sources", () => {
    const blank = { id: "blank", source: { kind: "blank", width: 100, height: 100 }, rotation: 0, crop: zeroCrop } as const;
    const doc = insertPageAfter("base-0", blank)(initialDoc(sizes));
    expect(doc.pages.map((page) => page.id)).toEqual(["base-0", "blank", "base-1"]);
    expect(sourcePages(2, 3).map((page) => page.source)).toEqual([
      { kind: "base", sourceIndex: 2, pageIndex: 0 },
      { kind: "base", sourceIndex: 2, pageIndex: 1 },
      { kind: "base", sourceIndex: 2, pageIndex: 2 },
    ]);
  });

  it("normalizes boxes drawn backwards and drops tiny ones", () => {
    const box: FrameAnnotation = { id: "b", kind: "rect", pageId: "p", x: 0.5, y: 0.5, width: -0.2, height: -0.1, color: "#111111", fill: null, stroke: 2 };
    const done = finishShape(box);
    expect(done?.kind === "rect" && [done.x, done.y, done.width, done.height].map((value) => value.toFixed(6))).toEqual([
      "0.300000",
      "0.400000",
      "0.200000",
      "0.100000",
    ]);
    expect(finishShape({ ...box, width: 0.005, height: 0.3 })).toBeNull();
    expect(newShape("highlight", "p", { x: 0, y: 0 }, defaultStyle).color).toBe(defaultStyle.highlight);
    expect(newShape("redact", "p", { x: 0, y: 0 }, defaultStyle).color).toBe("#000000");
    expect(newShape("whiteout", "p", { x: 0, y: 0 }, defaultStyle).color).toBe("#ffffff");
    expect(newShape("ellipse", "p", { x: 0, y: 0 }, { ...defaultStyle, fill: "#dc2626", stroke: 4 })).toMatchObject({ fill: "#dc2626", stroke: 4 });
  });

  it("draws lines from where the press starts and drops tiny ones", () => {
    const line = newShape("arrow", "p", { x: 0.2, y: 0.2 }, defaultStyle);
    const grown = growShape(line, { x: 0.6, y: 0.3 });
    expect(finishShape(grown)).toMatchObject({ kind: "arrow", from: { x: 0.2, y: 0.2 }, to: { x: 0.6, y: 0.3 }, stroke: 2 });
    expect(finishShape(growShape(line, { x: 0.205, y: 0.2 }))).toBeNull();
  });

  it("moves items inside the page", () => {
    const box: Annotation = { id: "b", kind: "rect", pageId: "p", x: 0.9, y: 0.1, width: 0.1, height: 0.1, color: "#111111", fill: null, stroke: 2 };
    expect(shifted(box, { x: 0.5, y: -0.5 })).toMatchObject({ x: 0.9, y: 0 });
    const line: LineAnnotation = { id: "l", kind: "line", pageId: "p", from: { x: 0.1, y: 0.5 }, to: { x: 0.8, y: 0.6 }, color: "#111111", stroke: 2 };
    expect(rounded(shifted(line, { x: 0.5, y: 0.1 }))).toEqual([
      [0.3, 0.6],
      [1, 0.7],
    ]);
    const draw: DrawAnnotation = { id: "d", kind: "draw", pageId: "p", points: [{ x: 0.2, y: 0.2 }, { x: 0.4, y: 0.3 }], color: "#111111", strokeWidth: 2 };
    const moved = shifted(draw, { x: 0.8, y: -0.5 });
    expect(moved.kind === "draw" && moved.points.map((point) => [point.x.toFixed(6), point.y.toFixed(6)])).toEqual([
      ["0.800000", "0.000000"],
      ["1.000000", "0.100000"],
    ]);
  });

  it("fits inserted images and keeps their ratio when resized", () => {
    const image = newImage({ dataUrl: "data:image/png;base64,", mime: "image/png", width: 400, height: 200 }, "p", { width: 600, height: 800 });
    expect(image.width).toBe(0.34);
    expect(image.height).toBeCloseTo(0.34 * 0.5 * 0.75, 6);
    const bigger = resizedImage(image, 50);
    expect(bigger.width).toBeCloseTo(0.5, 6);
    expect((bigger.height ?? 0) / (bigger.width ?? 1)).toBeCloseTo(image.height / image.width, 6);
  });

  it("resizes boxes from any handle without turning them inside out", () => {
    const box: BoxAnnotation = { id: "b", kind: "redact", pageId: "p", x: 0.2, y: 0.2, width: 0.2, height: 0.1, color: "#000000" };
    expect(rounded(resized(box, { x: 1, y: 1 }, { x: 0.1, y: 0.05 }, sheet))).toEqual([0.2, 0.2, 0.3, 0.15]);
    expect(rounded(resized(box, { x: -1, y: 0 }, { x: -0.1, y: 0.3 }, sheet))).toEqual([0.1, 0.2, 0.3, 0.1]);
    expect(rounded(resized(box, { x: -1, y: 0 }, { x: 0.5, y: 0 }, sheet))).toEqual([0.39, 0.2, 0.01, 0.1]);
    expect(rounded(resized(box, { x: 0, y: 1 }, { x: 0.3, y: 2 }, sheet))).toEqual([0.2, 0.2, 0.2, 0.8]);
  });

  it("keeps the shape of images and drawings when resizing them", () => {
    const image: ImageAnnotation = { id: "i", kind: "image", pageId: "p", x: 0.1, y: 0.1, width: 0.3, height: 0.15, dataUrl: "", mime: "image/png" };
    const bigger = resized(image, { x: 1, y: 1 }, { x: 0.15, y: 0 }, sheet);
    expect(rounded(bigger)).toEqual([0.1, 0.1, 0.4038, 0.2019]);
    expect(rounded(resized(image, { x: -1, y: -1 }, { x: 0.1, y: 0.05 }, sheet))).toEqual([0.2, 0.15, 0.2, 0.1]);
    expect(rounded(resized(image, { x: 1, y: 1 }, { x: 5, y: 5 }, sheet))).toEqual([0.1, 0.1, 0.9, 0.45]);
    expect(rounded(resized(image, { x: 1, y: 1 }, { x: -5, y: -5 }, sheet))).toEqual([0.1, 0.1, 0.02, 0.01]);
    const draw: DrawAnnotation = { id: "d", kind: "draw", pageId: "p", points: [{ x: 0.2, y: 0.2 }, { x: 0.4, y: 0.3 }], color: "#111111", strokeWidth: 2 };
    expect(rounded(resized(draw, { x: 1, y: 1 }, { x: 0.2, y: 0 }, sheet))).toEqual([
      [0.2, 0.2],
      [0.5385, 0.3692],
    ]);
  });

  it("resizes text through its font size", () => {
    expect(resized(note, { x: 1, y: 1 }, { x: 0.1, y: 0.1 }, sheet)).toBe(note);
    expect([sizedText(note, 20.4).size, sizedText(note, 200).size, sizedText(note, 2).size]).toEqual([20, 96, 6]);
  });

  it("moves one end of a line and keeps it on the page", () => {
    const line: LineAnnotation = { id: "l", kind: "arrow", pageId: "p", from: { x: 0.1, y: 0.1 }, to: { x: 0.5, y: 0.5 }, color: "#111111", stroke: 2 };
    expect(rounded(resized(line, { end: "to" }, { x: 0.2, y: -0.1 }, sheet))).toEqual([
      [0.1, 0.1],
      [0.7, 0.4],
    ]);
    expect(rounded(resized(line, { end: "from" }, { x: -0.5, y: 0 }, sheet))).toEqual([
      [0, 0.1],
      [0.5, 0.5],
    ]);
    expect(resized(line, { x: 1, y: 1 }, { x: 0.2, y: 0.2 }, sheet)).toBe(line);
  });

  it("places text so the first line sits on the tap", () => {
    const text = textAt("p", { x: 0.3, y: 0.5 }, "", { ...defaultStyle, size: 16, font: "serif", bold: true }, sheet);
    expect(text).toMatchObject({ kind: "text", pageId: "p", x: 0.3, text: "", size: 16, font: "serif", bold: true, italic: false, align: "left" });
    expect(text.y).toBeCloseTo(0.5 - 10 / 800, 6);
    expect(textAt("p", { x: 0.3, y: 0 }, "", defaultStyle, sheet).y).toBe(0);
  });

  it("centers marks on the tap and keeps them inside the page", () => {
    const mark = newMark("check", "p", { x: 0.5, y: 0.5 }, sheet, { ...defaultStyle, size: 24, color: "#2563eb" });
    expect(mark).toMatchObject({ kind: "mark", mark: "check", color: "#2563eb" });
    expect(rounded(mark)).toEqual([0.48, 0.485, 0.04, 0.03]);
    expect(rounded(newMark("dot", "p", { x: 1, y: 0 }, sheet, { ...defaultStyle, size: 2 }))).toEqual([0.99, 0, 0.01, 0.0075]);
  });

  it("places a signature at a readable size with its own shape", () => {
    const signature = newSignature(encoded, "p", { x: 0.5, y: 0.5 }, sheet);
    expect(signature).toMatchObject({ kind: "image", signature: true });
    expect(signature.width * 600).toBeCloseTo(180, 6);
    expect(signature.height * 800).toBeCloseTo(45, 6);
    const tall = newSignature({ ...encoded, width: 100, height: 400 }, "p", { x: 0.5, y: 0.5 }, sheet);
    expect(tall.height * 800).toBeCloseTo(240, 6);
    expect(tall.width * 600).toBeCloseTo(60, 6);
    expect(newSignature(encoded, "p", { x: 0.5, y: 0.5 }, { width: 2000, height: 2000 }).width * 2000).toBeCloseTo(200, 6);
  });

  it("copies items to any page with a new id", () => {
    const copy = copyOf(note, "q", { x: 0.02, y: 0.02 });
    expect(copy).toMatchObject({ ...note, id: expect.any(String), pageId: "q", x: expect.closeTo(0.12, 6), y: expect.closeTo(0.12, 6) });
    expect(copy.id).not.toBe(note.id);
    const image: ImageAnnotation = { id: "i", kind: "image", pageId: "p", x: 0.8, y: 0.1, width: 0.2, height: 0.1, dataUrl: "", mime: "image/png" };
    expect(rounded(copyOf(image, "p", { x: 0.05, y: 0 }))).toEqual([0.8, 0.1, 0.2, 0.1]);
    expect(copyOf({ ...note, edit }, "p", { x: 0, y: 0 })).not.toHaveProperty("edit");
  });

  it("restyles each kind of item with what it has", () => {
    expect(restyled(note, { size: 200, font: "mono", italic: true, align: "right", stroke: 8 })).toMatchObject({
      size: 96,
      font: "mono",
      italic: true,
      align: "right",
    });
    const frame: FrameAnnotation = { id: "f", kind: "ellipse", pageId: "p", x: 0, y: 0, width: 0.1, height: 0.1, color: "#111111", fill: "#ffffff", stroke: 2 };
    expect(restyled(frame, { fill: null })).toMatchObject({ fill: null, stroke: 2 });
    expect(restyled(frame, { color: "#dc2626" })).toMatchObject({ color: "#dc2626", fill: "#ffffff" });
    const draw: DrawAnnotation = { id: "d", kind: "draw", pageId: "p", points: [{ x: 0.2, y: 0.2 }], color: "#111111", strokeWidth: 2 };
    expect(restyled(draw, { stroke: 4 })).toMatchObject({ strokeWidth: 4 });
    const box: BoxAnnotation = { id: "w", kind: "whiteout", pageId: "p", x: 0, y: 0, width: 0.1, height: 0.1, color: "#ffffff" };
    expect(restyled(box, { color: "#dc2626" })).toBe(box);
  });

  it("drops text left empty and nothing else", () => {
    const empty = addAnnotation({ ...note, text: "  " })(initialDoc(sizes));
    expect(dropEmpty("t")(empty).annotations).toEqual([]);
    const kept = addAnnotation(note)(initialDoc(sizes));
    expect(dropEmpty("t")(kept)).toBe(kept);
    expect(removeAnnotation("missing")(kept)).toBe(kept);
    const erased = addAnnotation({ ...note, text: "", edit })(initialDoc(sizes));
    expect(dropEmpty("t")(erased)).toBe(erased);
  });

  it("gives drafts from before the new text and shape options their defaults", () => {
    const { font, bold, italic, align, ...old } = note;
    expect(upgraded(old as Annotation)).toEqual(note);
    const frame = { id: "f", kind: "rect", pageId: "p", x: 0, y: 0, width: 0.1, height: 0.1, color: "#111111" };
    expect(upgraded(frame as Annotation)).toEqual({ ...frame, fill: null, stroke: 2 });
  });

  it("keeps the highlight color apart from the ink color", () => {
    expect(restyle(defaultStyle, "highlight", { color: "#86efac" })).toEqual({ ...defaultStyle, highlight: "#86efac" });
    expect(restyle(defaultStyle, "text", { color: "#dc2626", size: 20 })).toEqual({ ...defaultStyle, color: "#dc2626", size: 20 });
    expect(restyle(defaultStyle, "whiteout", { color: "#dc2626" })).toBe(defaultStyle);
  });

  it("forgets an export result once the document changes", () => {
    const doc = initialDoc(sizes);
    const done = { status: "done", doc, file: new File([], "a.pdf"), size: 10 } as const;
    expect(currentOutcome(done, doc)).toBe(done);
    expect(currentOutcome(done, withNote(doc))).toEqual({ status: "idle" });
  });
});
