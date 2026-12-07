import {
  degrees,
  LineCapStyle,
  PDFDict,
  type PDFDocument,
  type PDFFont,
  PDFHexString,
  type PDFImage,
  PDFName,
  type PDFPage,
  rgb,
  StandardFonts,
} from "pdf-lib";
import type { Box, Point } from "~/lib/geometry";
import type { RedactBox } from "~/lib/mupdf/redact";
import { loadPdf, normalizeRotation, rotationOf, shownSize, visibleBox } from "~/lib/pdf-edit";
import { charsetOf, printableText } from "~/lib/pdf-text";
import { arrangePages, dropUnreachable, type Placement } from "./arrange";
import { fillForm, type FormFieldValues } from "./form";

export type EditorTool = "select" | "text" | "highlight" | "redact" | "rect" | "draw";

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
};

export type BoxAnnotation = {
  id: string;
  kind: "highlight" | "redact" | "rect";
  pageId: string;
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
};

export type Annotation = TextAnnotation | BoxAnnotation | DrawAnnotation | ImageAnnotation;

type Frame = { box: Box; angle: number; shown: { width: number; height: number } };
type Redact = (source: Uint8Array, boxes: RedactBox[]) => Promise<Uint8Array>;
type Painter = { doc: PDFDocument; font: () => Promise<PDFFont>; image: (annotation: ImageAnnotation) => Promise<PDFImage> };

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
  else page.drawRectangle({ ...rect, borderColor: parseHexColor(annotation.color), borderWidth: 2 });
}

function drawLine(page: PDFPage, frame: Frame, annotation: DrawAnnotation) {
  const color = parseHexColor(annotation.color);
  const points = annotation.points.map((point) => visualToPdf(point.x, point.y, frame.box, frame.angle));
  for (let index = 1; index < points.length; index += 1) {
    page.drawLine({ start: points[index - 1], end: points[index], thickness: annotation.strokeWidth, color, lineCap: LineCapStyle.Round });
  }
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

async function drawText(page: PDFPage, frame: Frame, annotation: TextAnnotation, painter: Painter) {
  const font = await painter.font();
  const lines = printableText(annotation.text, charsetOf(font)).split("\n");
  const lineHeight = annotation.size * 1.25;
  const { width, height } = frame.shown;
  if (annotation.cover) {
    const pad = 3;
    const widest = Math.max(24, ...lines.map((line) => font.widthOfTextAtSize(line, annotation.size)));
    const left = Math.max(0, annotation.x - pad / width);
    const top = Math.max(0, annotation.y - pad / height);
    const rect = pdfRect(left, top, Math.min(1 - left, (widest + pad * 2) / width), Math.min(1 - top, (lines.length * lineHeight + pad * 2) / height), frame);
    page.drawRectangle({ ...rect, color: rgb(1, 1, 1) });
  }
  const color = parseHexColor(annotation.color);
  lines.forEach((line, index) => {
    if (!line) return;
    const origin = visualToPdf(annotation.x, annotation.y + ((index + 0.85) * lineHeight) / height, frame.box, frame.angle);
    page.drawText(line, { ...origin, size: annotation.size, font, color, rotate: degrees(frame.angle) });
  });
}

function layered(annotations: Annotation[], blank: boolean) {
  const redactions = blank ? annotations.filter((annotation) => annotation.kind === "redact") : [];
  const shapes = annotations.filter((annotation) => annotation.kind === "highlight" || annotation.kind === "rect" || annotation.kind === "draw");
  const rest = annotations.filter((annotation) => annotation.kind === "text" || annotation.kind === "image");
  return [...redactions, ...shapes, ...rest];
}

async function paint(page: PDFPage, frame: Frame, annotations: Annotation[], painter: Painter) {
  for (const annotation of annotations) {
    if (annotation.kind === "text") await drawText(page, frame, annotation, painter);
    else if (annotation.kind === "image") await drawImage(page, frame, annotation, painter);
    else if (annotation.kind === "draw") drawLine(page, frame, annotation);
    else drawBox(page, frame, annotation);
  }
}

function painterFor(doc: PDFDocument): Painter {
  let font: Promise<PDFFont> | undefined;
  const images = new Map<string, Promise<PDFImage>>();
  return {
    doc,
    font: () => (font ??= doc.embedFont(StandardFonts.Helvetica)),
    image: (annotation) => {
      const found =
        images.get(annotation.dataUrl) ??
        (annotation.mime === "image/jpeg" ? doc.embedJpg(dataUrlToBytes(annotation.dataUrl)) : doc.embedPng(dataUrlToBytes(annotation.dataUrl)));
      images.set(annotation.dataUrl, found);
      return found;
    },
  };
}

function redactionsBySource(pages: PageItem[], annotations: Annotation[]) {
  const found = new Map<number, RedactBox[]>();
  for (const item of pages) {
    if (item.source.kind !== "base") continue;
    const source = item.source.sourceIndex ?? 0;
    const page = item.source.pageIndex;
    for (const annotation of annotations) {
      if (annotation.pageId !== item.id || annotation.kind !== "redact") continue;
      found.set(source, [...(found.get(source) ?? []), { page, ...unturned(annotation, item.rotation) }]);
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
    await paint(page, frame, layered(list, item.source.kind === "blank"), painter);
    applyCrop(page, frame, item.crop);
  }
  applyMeta(doc, meta);
  await doc.flush();
  dropUnreachable(doc);
  return doc.save({ updateFieldAppearances: false });
}
