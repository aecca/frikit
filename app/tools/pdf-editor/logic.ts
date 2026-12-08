import {
  degrees,
  LineCapStyle,
  LineJoinStyle,
  PDFDict,
  type PDFDocument,
  type PDFFont,
  PDFHexString,
  type PDFImage,
  PDFName,
  type PDFPage,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setLineJoin,
  StandardFonts,
} from "pdf-lib";
import type { Box, Point } from "~/lib/geometry";
import type { RedactBox } from "~/lib/mupdf/redact";
import { loadPdf, normalizeRotation, rotationOf, shownSize, visibleBox } from "~/lib/pdf-edit";
import { charsetOf, printableText } from "~/lib/pdf-text";
import { arrangePages, dropUnreachable, type Placement } from "./arrange";
import { alignShare, baselineOf, type FontFamily, lineHeight, standardFont, type TextAlign } from "./fonts";
import { fillForm, type FormFieldValues } from "./form";
import { type Drawing, ellipsePath, freehandPath, lineDrawing, type MarkKind, markDrawing } from "./shapes";

export type EditorTool = "select" | "edit" | "text" | "signature" | "mark" | "highlight" | "shape" | "whiteout" | "redact" | "draw";

export type CropMargins = { top: number; right: number; bottom: number; left: number };

export type PdfMeta = { title: string; author: string; subject: string; keywords: string };

export type PageSource =
  | { kind: "base"; sourceIndex?: number; pageIndex: number }
  | { kind: "blank"; width: number; height: number };

export type PageItem = {
  id: string;
  source: PageSource;
  rotation: number;
  crop: CropMargins;
};

export type TextEdit = { area: Box; background: string; paint: boolean; similar: boolean };

export type TextAnnotation = {
  id: string;
  kind: "text";
  pageId: string;
  x: number;
  y: number;
  text: string;
  size: number;
  color: string;
  cover: boolean;
  font: FontFamily;
  bold: boolean;
  italic: boolean;
  align: TextAlign;
  edit?: TextEdit;
};

export type BoxAnnotation = {
  id: string;
  kind: "highlight" | "redact" | "whiteout";
  pageId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
};

export type FrameAnnotation = {
  id: string;
  kind: "rect" | "ellipse";
  pageId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  fill: string | null;
  stroke: number;
};

export type LineAnnotation = {
  id: string;
  kind: "line" | "arrow";
  pageId: string;
  from: Point;
  to: Point;
  color: string;
  stroke: number;
};

export type MarkAnnotation = {
  id: string;
  kind: "mark";
  pageId: string;
  mark: MarkKind;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
};

export type DrawAnnotation = {
  id: string;
  kind: "draw";
  pageId: string;
  points: { x: number; y: number }[];
  color: string;
  strokeWidth: number;
};

export type ImageAnnotation = {
  id: string;
  kind: "image";
  pageId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  mime: "image/png" | "image/jpeg";
  signature?: boolean;
};

export type Annotation = TextAnnotation | BoxAnnotation | FrameAnnotation | LineAnnotation | MarkAnnotation | DrawAnnotation | ImageAnnotation;
export type ShapeKind = "rect" | "ellipse" | "line" | "arrow";

type Frame = { box: Box; angle: number; shown: { width: number; height: number } };
type Redact = (source: Uint8Array, boxes: RedactBox[]) => Promise<Uint8Array>;
type Painter = { doc: PDFDocument; font: (face?: TextAnnotation) => Promise<PDFFont>; image: (annotation: ImageAnnotation) => Promise<PDFImage> };

export const zeroCrop: CropMargins = { top: 0, right: 0, bottom: 0, left: 0 };
export const emptyMeta: PdfMeta = { title: "", author: "", subject: "", keywords: "" };

const metaKeys = { title: "Title", author: "Author", subject: "Subject", keywords: "Keywords" } as const;
const metaFields = ["title", "author", "subject", "keywords"] as const;

export function parseHexColor(hex: string) {
  const clean = hex.replace(/^#/, "");
  const full = clean.length === 3 ? clean.replace(/./g, (c) => c + c) : clean;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num) || full.length !== 6) return rgb(0.1, 0.1, 0.1);
  return rgb(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
}

export function clampCrop(crop: CropMargins, width: number, height: number): CropMargins {
  const minRemain = 36;
  const left = Math.max(0, Math.min(crop.left, Math.max(0, width - minRemain)));
  const right = Math.max(0, Math.min(crop.right, Math.max(0, width - minRemain - left)));
  const top = Math.max(0, Math.min(crop.top, Math.max(0, height - minRemain)));
  const bottom = Math.max(0, Math.min(crop.bottom, Math.max(0, height - minRemain - top)));
  return { top, right, bottom, left };
}

export function visualToPdf(u: number, v: number, box: Box, angle: number): Point {
  const turn = normalizeRotation(angle);
  if (turn === 90) return { x: box.x + v * box.width, y: box.y + u * box.height };
  if (turn === 180) return { x: box.x + (1 - u) * box.width, y: box.y + v * box.height };
  if (turn === 270) return { x: box.x + (1 - v) * box.width, y: box.y + (1 - u) * box.height };
  return { x: box.x + u * box.width, y: box.y + (1 - v) * box.height };
}

function pdfRect(x: number, y: number, width: number, height: number, frame: Frame): Box {
  const a = visualToPdf(x, y, frame.box, frame.angle);
  const b = visualToPdf(x + width, y + height, frame.box, frame.angle);
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

function unturned(box: Box, rotation: number): Box {
  const turn = normalizeRotation(rotation);
  const corner = (u: number, v: number): Point => {
    if (turn === 90) return { x: v, y: 1 - u };
    if (turn === 180) return { x: 1 - u, y: 1 - v };
    if (turn === 270) return { x: 1 - v, y: u };
    return { x: u, y: v };
  };
  const a = corner(box.x, box.y);
  const b = corner(box.x + box.width, box.y + box.height);
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(",");
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function metaOf(doc: PDFDocument): PdfMeta {
  return {
    title: doc.getTitle() ?? "",
    author: doc.getAuthor() ?? "",
    subject: doc.getSubject() ?? "",
    keywords: doc.getKeywords() ?? "",
  };
}

export async function readPdfMeta(bytes: Uint8Array): Promise<PdfMeta> {
  return metaOf(await loadPdf(bytes));
}

function applyMeta(doc: PDFDocument, meta: PdfMeta) {
  const current = metaOf(doc);
  if (metaFields.every((field) => current[field] === meta[field])) return;
  doc.catalog.delete(PDFName.of("Metadata"));
  if (metaFields.every((field) => meta[field].trim() === "")) {
    doc.context.trailerInfo.Info = undefined;
    return;
  }
  doc.setModificationDate(new Date());
  const info = doc.context.lookup(doc.context.trailerInfo.Info);
  if (!(info instanceof PDFDict)) return;
  for (const field of metaFields) {
    const key = PDFName.of(metaKeys[field]);
    const value = meta[field].trim();
    if (value) info.set(key, PDFHexString.fromText(value));
    else info.delete(key);
  }
}

function frameOf(page: PDFPage): Frame {
  const box = visibleBox(page.getMediaBox(), page.getCropBox());
  const angle = rotationOf(page);
  return { box, angle, shown: shownSize(box, angle) };
}

function applyCrop(page: PDFPage, frame: Frame, margins: CropMargins) {
  const { width, height } = frame.shown;
  const crop = clampCrop(margins, width, height);
  if (crop.top + crop.right + crop.bottom + crop.left === 0) return;
  const kept = pdfRect(crop.left / width, crop.top / height, 1 - (crop.left + crop.right) / width, 1 - (crop.top + crop.bottom) / height, frame);
  page.setCropBox(kept.x, kept.y, kept.width, kept.height);
}

function drawBox(page: PDFPage, frame: Frame, annotation: BoxAnnotation) {
  const rect = pdfRect(annotation.x, annotation.y, annotation.width, annotation.height, frame);
  if (annotation.kind === "highlight") page.drawRectangle({ ...rect, color: parseHexColor(annotation.color), opacity: 0.35 });
  else if (annotation.kind === "redact") page.drawRectangle({ ...rect, color: rgb(0, 0, 0) });
  else page.drawRectangle({ ...rect, color: rgb(1, 1, 1) });
}

function drawPath(page: PDFPage, frame: Frame, d: string, look: { fill?: string; stroke?: string; width?: number }) {
  const origin = visualToPdf(0, 0, frame.box, frame.angle);
  const stroke = look.stroke && look.width ? { borderColor: parseHexColor(look.stroke), borderWidth: look.width, borderLineCap: LineCapStyle.Round } : {};
  page.pushOperators(pushGraphicsState(), setLineJoin(LineJoinStyle.Round));
  page.drawSvgPath(d, { ...origin, rotate: degrees(frame.angle), ...(look.fill ? { color: parseHexColor(look.fill) } : {}), ...stroke });
  page.pushOperators(popGraphicsState());
}

function drawDrawing(page: PDFPage, frame: Frame, drawing: Drawing, color: string) {
  for (const fill of drawing.fills) drawPath(page, frame, fill, { fill: color });
  for (const stroke of drawing.strokes) drawPath(page, frame, stroke.d, { stroke: color, width: stroke.width });
}

function drawFrame(page: PDFPage, frame: Frame, annotation: FrameAnnotation) {
  const look = { fill: annotation.fill ?? undefined, stroke: annotation.color, width: annotation.stroke };
  if (annotation.kind === "ellipse") {
    drawPath(page, frame, ellipsePath(annotation, frame.shown), look);
    return;
  }
  const rect = pdfRect(annotation.x, annotation.y, annotation.width, annotation.height, frame);
  page.drawRectangle({
    ...rect,
    ...(look.fill ? { color: parseHexColor(look.fill) } : {}),
    ...(look.width > 0 ? { borderColor: parseHexColor(look.stroke), borderWidth: look.width } : {}),
  });
}

function drawFreehand(page: PDFPage, frame: Frame, annotation: DrawAnnotation) {
  drawPath(page, frame, freehandPath(annotation.points, frame.shown), { stroke: annotation.color, width: annotation.strokeWidth });
}

async function drawImage(page: PDFPage, frame: Frame, annotation: ImageAnnotation, painter: Painter) {
  const image = await painter.image(annotation);
  const corner = visualToPdf(annotation.x, annotation.y + annotation.height, frame.box, frame.angle);
  page.drawImage(image, {
    ...corner,
    width: annotation.width * frame.shown.width,
    height: annotation.height * frame.shown.height,
    rotate: degrees(frame.angle),
  });
}

function paintCovers(page: PDFPage, frame: Frame, annotations: Annotation[]) {
  const { width, height } = frame.shown;
  for (const annotation of annotations) {
    if (annotation.kind !== "text" || !annotation.edit?.paint) continue;
    const { area, background } = annotation.edit;
    const left = Math.max(0, area.x - 1 / width);
    const top = Math.max(0, area.y - 1 / height);
    page.drawRectangle({ ...pdfRect(left, top, Math.min(1 - left, area.width + 2 / width), Math.min(1 - top, area.height + 2 / height), frame), color: parseHexColor(background) });
  }
}

async function drawText(page: PDFPage, frame: Frame, annotation: TextAnnotation, painter: Painter) {
  const font = await painter.font(annotation);
  const lines = printableText(annotation.text, charsetOf(font)).split("\n");
  const { size } = annotation;
  const leading = size * lineHeight;
  const { width, height } = frame.shown;
  const widths = lines.map((line) => font.widthOfTextAtSize(line, size));
  const widest = Math.max(0, ...widths);
  if (annotation.cover) {
    const pad = 3;
    const left = Math.max(0, annotation.x - pad / width);
    const top = Math.max(0, annotation.y - pad / height);
    const rect = pdfRect(left, top, Math.min(1 - left, (Math.max(24, widest) + pad * 2) / width), Math.min(1 - top, (lines.length * leading + pad * 2) / height), frame);
    page.drawRectangle({ ...rect, color: rgb(1, 1, 1) });
  }
  const color = parseHexColor(annotation.color);
  const baseline = baselineOf(annotation.font) * size;
  lines.forEach((line, index) => {
    if (!line) return;
    const indent = (widest - widths[index]) * alignShare[annotation.align];
    const origin = visualToPdf(annotation.x + indent / width, annotation.y + (index * leading + baseline) / height, frame.box, frame.angle);
    page.drawText(line, { ...origin, size, font, color, rotate: degrees(frame.angle) });
  });
}

const layers: Record<Annotation["kind"], number> = {
  whiteout: 0,
  redact: 1,
  highlight: 2,
  rect: 3,
  ellipse: 3,
  line: 3,
  arrow: 3,
  draw: 3,
  mark: 4,
  text: 4,
  image: 4,
};

function layered(annotations: Annotation[], blank: boolean) {
  return annotations
    .filter((annotation) => blank || annotation.kind !== "redact")
    .map((annotation, index) => ({ annotation, index }))
    .sort((a, b) => layers[a.annotation.kind] - layers[b.annotation.kind] || a.index - b.index)
    .map(({ annotation }) => annotation);
}

async function paint(page: PDFPage, frame: Frame, annotations: Annotation[], painter: Painter) {
  for (const annotation of annotations) {
    switch (annotation.kind) {
      case "text":
        await drawText(page, frame, annotation, painter);
        break;
      case "image":
        await drawImage(page, frame, annotation, painter);
        break;
      case "draw":
        drawFreehand(page, frame, annotation);
        break;
      case "rect":
      case "ellipse":
        drawFrame(page, frame, annotation);
        break;
      case "line":
      case "arrow":
        drawDrawing(page, frame, lineDrawing(annotation.from, annotation.to, annotation.stroke, annotation.kind === "arrow", frame.shown), annotation.color);
        break;
      case "mark":
        drawDrawing(page, frame, markDrawing(annotation.mark, annotation, frame.shown), annotation.color);
        break;
      default:
        drawBox(page, frame, annotation);
    }
  }
}

function painterFor(doc: PDFDocument): Painter {
  const fonts = new Map<string, Promise<PDFFont>>();
  const images = new Map<string, Promise<PDFImage>>();
  return {
    doc,
    font: (face) => {
      const name = face ? standardFont(face) : StandardFonts.Helvetica;
      const found = fonts.get(name) ?? doc.embedFont(name);
      fonts.set(name, found);
      return found;
    },
    image: (annotation) => {
      const found =
        images.get(annotation.dataUrl) ??
        (annotation.mime === "image/jpeg" ? doc.embedJpg(dataUrlToBytes(annotation.dataUrl)) : doc.embedPng(dataUrlToBytes(annotation.dataUrl)));
      images.set(annotation.dataUrl, found);
      return found;
    },
  };
}

function textBand(area: Box): Box {
  return { x: area.x, y: area.y + area.height * 0.2, width: area.width, height: area.height * 0.6 };
}

function erasedBy(annotation: Annotation, rotation: number): Omit<RedactBox, "page"> | null {
  if (annotation.kind === "redact") return unturned(annotation, rotation);
  if (annotation.kind === "text" && annotation.edit) return { ...unturned(textBand(annotation.edit.area), rotation), text: true };
  return null;
}

function redactionsBySource(pages: PageItem[], annotations: Annotation[]) {
  const found = new Map<number, RedactBox[]>();
  for (const item of pages) {
    if (item.source.kind !== "base") continue;
    const source = item.source.sourceIndex ?? 0;
    const page = item.source.pageIndex;
    for (const annotation of annotations) {
      const box = annotation.pageId === item.id ? erasedBy(annotation, item.rotation) : null;
      if (box) found.set(source, [...(found.get(source) ?? []), { page, ...box }]);
    }
  }
  return found;
}

function placementOf(item: PageItem): Placement {
  if (item.source.kind === "blank") return { kind: "blank", size: { width: item.source.width, height: item.source.height } };
  return { kind: "base", source: item.source.sourceIndex ?? 0, index: item.source.pageIndex };
}

export function needsRedaction(pages: PageItem[], annotations: Annotation[]) {
  return redactionsBySource(pages, annotations).size > 0;
}

export async function exportEditedPdf({
  baseBytes,
  extraSources = [],
  pages,
  annotations,
  meta,
  formValues = {},
  flattenForm = false,
  redact,
}: {
  baseBytes: Uint8Array;
  extraSources?: Uint8Array[];
  pages: PageItem[];
  annotations: Annotation[];
  meta: PdfMeta;
  formValues?: FormFieldValues;
  flattenForm?: boolean;
  redact?: Redact;
}) {
  const boxes = redactionsBySource(pages, annotations);
  if (boxes.size > 0 && !redact) throw new Error("Redaction needs the PDF engine");
  const sources = await Promise.all(
    [baseBytes, ...extraSources].map((bytes, index) => {
      const list = boxes.get(index);
      return list && redact ? redact(bytes, list) : bytes;
    }),
  );
  const [doc, ...extras] = await Promise.all(sources.map(loadPdf));
  const painter = painterFor(doc);
  if (flattenForm || Object.keys(formValues).length > 0) fillForm(doc, formValues, flattenForm, await painter.font());
  const placed = await arrangePages(doc, extras, pages.map(placementOf));
  for (const [index, item] of pages.entries()) {
    const page = placed[index];
    const own = rotationOf(page);
    const turn = normalizeRotation(own + item.rotation);
    if (turn !== own) page.setRotation(degrees(turn));
    const frame = frameOf(page);
    const list = annotations.filter((annotation) => annotation.pageId === item.id);
    paintCovers(page, frame, list);
    await paint(page, frame, layered(list, item.source.kind === "blank"), painter);
    applyCrop(page, frame, item.crop);
  }
  applyMeta(doc, meta);
  await doc.flush();
  dropUnreachable(doc);
  return doc.save({ updateFieldAppearances: false });
}
