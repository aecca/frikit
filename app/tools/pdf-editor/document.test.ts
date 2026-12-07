import { describe, expect, it } from "vitest";
import {
  addAnnotation,
  currentOutcome,
  defaultStyle,
  type Doc,
  finishShape,
  initialDoc,
  insertPageAfter,
  newImage,
  newShape,
  removePage,
  resized,
  resizedImage,
  restyle,
  shifted,
  sizedText,
  sourcePages,
} from "./document";
import { type Annotation, type BoxAnnotation, type DrawAnnotation, type ImageAnnotation, type TextAnnotation, zeroCrop } from "./logic";

const sheet = { width: 600, height: 800 };

function rounded(annotation: Annotation) {
  const round = (value: number) => Number(value.toFixed(4));
  if (annotation.kind === "draw") return annotation.points.map((point) => [round(point.x), round(point.y)]);
  if (annotation.kind === "text") return [round(annotation.x), round(annotation.y), annotation.size];
  return [round(annotation.x), round(annotation.y), round(annotation.width), round(annotation.height)];
}

const sizes = [
  { width: 600, height: 800 },
  { width: 600, height: 800 },
];

function withNote(doc: Doc): Doc {
  const note: Annotation = { id: "n1", kind: "rect", pageId: "base-1", x: 0.1, y: 0.1, width: 0.2, height: 0.2, color: "#111111" };
  return addAnnotation(note)(doc);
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
    const box: BoxAnnotation = { id: "b", kind: "rect", pageId: "p", x: 0.5, y: 0.5, width: -0.2, height: -0.1, color: "#111111" };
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
  });

  it("moves items inside the page", () => {
    const box: Annotation = { id: "b", kind: "rect", pageId: "p", x: 0.9, y: 0.1, width: 0.1, height: 0.1, color: "#111111" };
    expect(shifted(box, { x: 0.5, y: -0.5 })).toMatchObject({ x: 0.9, y: 0 });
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
    const text: TextAnnotation = { id: "t", kind: "text", pageId: "p", x: 0.1, y: 0.1, text: "Hola", size: 14, color: "#111111", cover: false };
    expect(resized(text, { x: 1, y: 1 }, { x: 0.1, y: 0.1 }, sheet)).toBe(text);
    expect([sizedText(text, 20.4).size, sizedText(text, 200).size, sizedText(text, 2).size]).toEqual([20, 96, 6]);
  });

  it("keeps the highlight color apart from the ink color", () => {
    expect(restyle(defaultStyle, "highlight", { color: "#86efac" })).toEqual({ ...defaultStyle, highlight: "#86efac" });
    expect(restyle(defaultStyle, "text", { color: "#dc2626", size: 20 })).toEqual({ ...defaultStyle, color: "#dc2626", size: 20 });
  });

  it("forgets an export result once the document changes", () => {
    const doc = initialDoc(sizes);
    const done = { status: "done", doc, file: new File([], "a.pdf"), size: 10 } as const;
    expect(currentOutcome(done, doc)).toBe(done);
    expect(currentOutcome(done, withNote(doc))).toEqual({ status: "idle" });
  });
});
