import * as mupdf from "mupdf";
import { saveDocument, withDocument } from "./document";

export type RedactBox = { page: number; x: number; y: number; width: number; height: number; text?: boolean };

type Rect = [number, number, number, number];

const textOptions = "preserve-ligatures,preserve-whitespace,inhibit-spaces";
const dot = 0.05;

function inside(point: mupdf.Point, rect: Rect) {
  return point[0] >= rect[0] && point[0] <= rect[2] && point[1] >= rect[1] && point[1] <= rect[3];
}

function overlaps(a: Rect, b: Rect) {
  return Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1;
}

function centers(page: mupdf.PDFPage) {
  const list = page.toDisplayList(false);
  const text = list.toStructuredText(textOptions);
  const found: mupdf.Point[] = [];
  try {
    text.walk({
      onChar(_char, _origin, _font, _size, quad) {
        found.push([(quad[0] + quad[2] + quad[4] + quad[6]) / 4, (quad[1] + quad[3] + quad[5] + quad[7]) / 4]);
      },
    });
  } finally {
    text.destroy();
    list.destroy();
  }
  return found;
}

function covered(page: mupdf.PDFPage, rects: Rect[]) {
  return centers(page).filter((point) => rects.some((rect) => inside(point, rect)));
}

function removeText(page: mupdf.PDFPage, rects: Rect[]) {
  for (const rect of rects) page.createAnnotation("Redact").setRect(rect);
  page.applyRedactions(false, mupdf.PDFPage.REDACT_IMAGE_NONE, mupdf.PDFPage.REDACT_LINE_ART_NONE, mupdf.PDFPage.REDACT_TEXT_REMOVE);
}

function eraseText(page: mupdf.PDFPage, rects: Rect[]) {
  const hits = covered(page, rects);
  if (hits.length === 0) return;
  removeText(
    page,
    hits.map(([x, y]) => [x - dot, y - dot, x + dot, y + dot]),
  );
  if (covered(page, rects).length === 0) return;
  removeText(page, rects);
  if (covered(page, rects).length > 0) throw new Error("Text left under a redaction");
}

function eraseLines(page: mupdf.PDFPage, rects: Rect[]) {
  const before = centers(page);
  const hits = before.filter((point) => rects.some((rect) => inside(point, rect)));
  if (hits.length === 0) return;
  const rest = before.length - hits.length;
  removeText(
    page,
    hits.map(([x, y]) => [x - dot, y - dot, x + dot, y + dot]),
  );
  if (covered(page, rects).length > 0) removeText(page, rects);
  const after = centers(page);
  if (after.some((point) => rects.some((rect) => inside(point, rect)))) throw new Error("Text left under an edit");
  if (after.length < rest) throw new Error("Text next to an edit was removed");
}

function detach(list: mupdf.PDFObject, target: mupdf.PDFObject) {
  if (!target.isIndirect()) return;
  for (let index = list.length - 1; index >= 0; index -= 1) {
    const item = list.get(index);
    if (item.isIndirect() && item.asIndirect() === target.asIndirect()) list.delete(index);
  }
}

function dropField(fields: mupdf.PDFObject, field: mupdf.PDFObject) {
  const parent = field.get("Parent");
  if (parent.isNull()) {
    detach(fields, field);
    return;
  }
  const kids = parent.get("Kids");
  if (kids.isArray()) detach(kids, field);
  if (!kids.isArray() || kids.length === 0) dropField(fields, parent);
}

function eraseFields(document: mupdf.PDFDocument, page: mupdf.PDFPage, rects: Rect[]) {
  const hit = page.getWidgets().filter((widget) => rects.some((rect) => overlaps(widget.getBounds(), rect)));
  if (hit.length === 0) return;
  const form = document.getTrailer().get("Root").get("AcroForm");
  const fields = form.isDictionary() ? form.get("Fields") : null;
  for (const widget of hit) {
    const field = widget.getObject();
    page.deleteAnnotation(widget);
    if (fields?.isArray()) dropField(fields, field);
  }
  if (form.isDictionary()) form.delete("XFA");
}

function annotationNumbers(page: mupdf.PDFPage) {
  const found = new Set<number>();
  const annots = page.getObject().get("Annots");
  for (let index = 0; annots.isArray() && index < annots.length; index += 1) {
    const item = annots.get(index);
    if (item.isIndirect()) found.add(item.asIndirect());
  }
  return found;
}

function pointsAt(kid: mupdf.PDFObject, removed: ReadonlySet<number>) {
  if (!kid.isDictionary()) return false;
  const target = kid.get("Obj");
  return target.isIndirect() && removed.has(target.asIndirect());
}

function pruneElements(node: mupdf.PDFObject, removed: ReadonlySet<number>, seen: Set<number>, depth = 0) {
  if (depth > 128 || !node.isDictionary()) return;
  if (node.isIndirect()) {
    if (seen.has(node.asIndirect())) return;
    seen.add(node.asIndirect());
  }
  const kids = node.get("K");
  if (!kids.isArray()) {
    if (pointsAt(kids, removed)) node.delete("K");
    else pruneElements(kids, removed, seen, depth + 1);
    return;
  }
  for (let index = kids.length - 1; index >= 0; index -= 1) {
    const kid = kids.get(index);
    if (pointsAt(kid, removed)) kids.delete(index);
    else pruneElements(kid, removed, seen, depth + 1);
  }
}

function pruneNumbers(node: mupdf.PDFObject, keys: ReadonlySet<number>, depth = 0) {
  if (depth > 32 || !node.isDictionary()) return;
  const nums = node.get("Nums");
  for (let index = nums.isArray() ? (nums.length & ~1) - 2 : -1; index >= 0; index -= 2) {
    const key = nums.get(index);
    if (!key.isNumber() || !keys.has(key.asNumber())) continue;
    nums.delete(index + 1);
    nums.delete(index);
  }
  const kids = node.get("Kids");
  for (let index = 0; kids.isArray() && index < kids.length; index += 1) pruneNumbers(kids.get(index), keys, depth + 1);
}

function forget(document: mupdf.PDFDocument, removed: ReadonlySet<number>) {
  if (removed.size === 0) return;
  const keys = new Set<number>();
  for (const number of removed) {
    const annotation = document.newIndirect(number);
    if (!annotation.isDictionary()) continue;
    const parent = annotation.get("StructParent");
    if (parent.isNumber()) keys.add(parent.asNumber());
    const names: string[] = [];
    annotation.forEach((_value, key) => {
      if (typeof key === "string" && key !== "Type" && key !== "Subtype") names.push(key);
    });
    for (const key of names) annotation.delete(key);
  }
  const root = document.getTrailer().get("Root").get("StructTreeRoot");
  if (!root.isDictionary()) return;
  pruneElements(root, removed, new Set());
  pruneNumbers(root.get("ParentTree"), keys);
}

function pageRects(page: mupdf.PDFPage, boxes: RedactBox[]): Rect[] {
  const [x0, y0, x1, y1] = page.getBounds();
  const width = x1 - x0;
  const height = y1 - y0;
  return boxes.map((box) => [
    x0 + box.x * width,
    y0 + box.y * height,
    x0 + (box.x + box.width) * width,
    y0 + (box.y + box.height) * height,
  ]);
}

function redactPage(document: mupdf.PDFDocument, index: number, boxes: RedactBox[]) {
  const page = document.loadPage(index);
  try {
    const lines = boxes.filter((box) => box.text);
    const covers = boxes.filter((box) => !box.text);
    if (lines.length > 0) eraseLines(page, pageRects(page, lines));
    if (covers.length === 0) return [];
    const before = annotationNumbers(page);
    const rects = pageRects(page, covers);
    eraseText(page, rects);
    eraseFields(document, page, rects);
    for (const rect of rects) page.createAnnotation("Redact").setRect(rect);
    page.applyRedactions(true, mupdf.PDFPage.REDACT_IMAGE_PIXELS, mupdf.PDFPage.REDACT_LINE_ART_REMOVE_IF_COVERED, mupdf.PDFPage.REDACT_TEXT_NONE);
    const after = annotationNumbers(page);
    return [...before].filter((number) => !after.has(number));
  } finally {
    page.destroy();
  }
}

export function redactPdf(data: Uint8Array, boxes: RedactBox[]) {
  return withDocument(data, undefined, (document) => {
    const count = document.countPages();
    const pages = new Map<number, RedactBox[]>();
    for (const box of boxes) {
      if (box.page < 0 || box.page >= count || box.width <= 0 || box.height <= 0) continue;
      pages.set(box.page, [...(pages.get(box.page) ?? []), box]);
    }
    const removed = new Set([...pages].flatMap(([index, list]) => redactPage(document, index, list)));
    forget(document, removed);
    return saveDocument(document, { garbage: "compact", compress: "yes" });
  });
}
