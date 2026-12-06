import {
  degrees,
  PDFCheckBox,
  type PDFDocument,
  PDFDropdown,
  type PDFFont,
  type PDFPage,
  PDFRadioGroup,
  PDFTextField,
  rgb,
  StandardFonts,
} from "pdf-lib";
import type { Box, Point } from "~/lib/geometry";
import { loadPdf, newPdf, normalizeRotation, pageFrame, rotationOf, shownSize } from "~/lib/pdf-edit";

export type EditorTool = "select" | "text" | "highlight" | "redact" | "rect" | "draw";

export type CropMargins = { top: number; right: number; bottom: number; left: number };

export type PdfMeta = { title: string; author: string; subject: string; keywords: string };

export type PdfFormField =
  | { name: string; kind: "text"; value: string; multiline: boolean }
  | { name: string; kind: "checkbox"; checked: boolean }
  | { name: string; kind: "select"; value: string; options: string[] };

export type FormFieldValues = Record<string, string | boolean>;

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

export type FlattenedPage = { jpegBytes: Uint8Array; width: number; height: number };

export const zeroCrop: CropMargins = { top: 0, right: 0, bottom: 0, left: 0 };
export const emptyMeta: PdfMeta = { title: "", author: "", subject: "", keywords: "" };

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

export function visualToPdf(u: number, v: number, box: Box, angle: number) {
  const norm = normalizeRotation(angle);
  if (norm === 90) return { x: box.x + (1 - v) * box.width, y: box.y + (1 - u) * box.height };
  if (norm === 180) return { x: box.x + (1 - u) * box.width, y: box.y + v * box.height };
  if (norm === 270) return { x: box.x + v * box.width, y: box.y + u * box.height };
  return { x: box.x + u * box.width, y: box.y + (1 - v) * box.height };
}

function pdfRectFromVisual(x: number, y: number, width: number, height: number, box: Box, angle: number): Box {
  const a = visualToPdf(x, y, box, angle);
  const b = visualToPdf(x + width, y + height, box, angle);
  const minX = Math.min(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  return { x: minX, y: minY, width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

function toUserSpace(box: Box, turn: number, point: Point): Point {
  if (turn === 90) return { x: box.x + box.width - point.y, y: box.y + point.x };
  if (turn === 180) return { x: box.x + box.width - point.x, y: box.y + box.height - point.y };
  if (turn === 270) return { x: box.x + point.y, y: box.y + box.height - point.x };
  return { x: box.x + point.x, y: box.y + point.y };
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(",");
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function safeWinAnsi(text: string) {
  return text.replace(/[^\u0020-\u00FF\n]/g, "?");
}

export async function readPdfMeta(bytes: Uint8Array): Promise<PdfMeta> {
  const doc = await loadPdf(bytes);
  return {
    title: doc.getTitle() ?? "",
    author: doc.getAuthor() ?? "",
    subject: doc.getSubject() ?? "",
    keywords: doc.getKeywords() ?? "",
  };
}

export async function readPdfFormFields(bytes: Uint8Array): Promise<PdfFormField[]> {
  const doc = await loadPdf(bytes);
  try {
    const form = doc.getForm();
    const seen = new Set<string>();
    const result: PdfFormField[] = [];
    for (const field of form.getFields()) {
      const name = field.getName();
      if (!name || seen.has(name)) continue;
      if (field instanceof PDFTextField) {
        seen.add(name);
        result.push({ name, kind: "text", value: field.getText() ?? "", multiline: field.isMultiline() });
      } else if (field instanceof PDFCheckBox) {
        seen.add(name);
        result.push({ name, kind: "checkbox", checked: field.isChecked() });
      } else if (field instanceof PDFDropdown) {
        seen.add(name);
        result.push({ name, kind: "select", value: field.getSelected()[0] ?? "", options: field.getOptions() });
      } else if (field instanceof PDFRadioGroup) {
        seen.add(name);
        result.push({ name, kind: "select", value: field.getSelected() ?? "", options: field.getOptions() });
      }
    }
    return result;
  } catch {
    return [];
  }
}

function hasAcroFormFields(doc: PDFDocument) {
  try {
    return doc.getForm().getFields().length > 0;
  } catch {
    return false;
  }
}

function applyFormEdits(doc: PDFDocument, values: FormFieldValues, font: PDFFont, flatten: boolean) {
  try {
    const form = doc.getForm();
    for (const field of form.getFields()) {
      const name = field.getName();
      if (!(name in values)) continue;
      const val = values[name];
      if (field instanceof PDFTextField) {
        field.setText(safeWinAnsi(String(val ?? "")));
      } else if (field instanceof PDFCheckBox) {
        if (val) field.check();
        else field.uncheck();
      } else if (field instanceof PDFDropdown || field instanceof PDFRadioGroup) {
        const picked = typeof val === "string" ? val : "";
        if (picked && field.getOptions().includes(picked)) field.select(picked);
        else field.clear();
      }
    }
    try {
      form.updateFieldAppearances(font);
    } catch {
      // Some PDFs carry non-standard widget fonts; keep values even if appearance regeneration skips a widget.
    }
    if (flatten) form.flatten();
  } catch {
    // Ignore malformed AcroForm dictionaries so PDF export still succeeds.
  }
}

function applyMeta(doc: PDFDocument, meta: PdfMeta) {
  doc.setTitle(meta.title);
  doc.setAuthor(meta.author);
  doc.setSubject(meta.subject);
  doc.setKeywords(
    meta.keywords
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );
  doc.setCreator("frikit");
  doc.setProducer("frikit");
}

function applyCrop(page: PDFPage, rawCrop: CropMargins) {
  const { box, angle } = pageFrame(page);
  const visual = shownSize(box, angle);
  const crop = clampCrop(rawCrop, visual.width, visual.height);
  if (crop.top > 0 || crop.right > 0 || crop.bottom > 0 || crop.left > 0) {
    const cropped = pdfRectFromVisual(
      crop.left / visual.width,
      crop.top / visual.height,
      (visual.width - crop.left - crop.right) / visual.width,
      (visual.height - crop.top - crop.bottom) / visual.height,
      box,
      angle,
    );
    page.setCropBox(cropped.x, cropped.y, cropped.width, cropped.height);
  }
}

async function embedImages(output: PDFDocument, annotations: Annotation[]) {
  const images = annotations.filter((ann): ann is ImageAnnotation => ann.kind === "image");
  const embedded = await Promise.all(
    images.map((ann) => {
      const bytes = dataUrlToBytes(ann.dataUrl);
      return ann.mime === "image/jpeg" ? output.embedJpg(bytes) : output.embedPng(bytes);
    }),
  );
  return new Map(images.map((ann, index) => [ann.id, embedded[index]]));
}

async function drawAnnotationsVector(
  output: PDFDocument,
  page: PDFPage,
  annotations: Annotation[],
  font: Awaited<ReturnType<Awaited<ReturnType<typeof newPdf>>["embedFont"]>>,
) {
  const { box, angle } = pageFrame(page);
  const normAngle = normalizeRotation(angle);
  const visual = shownSize(box, normAngle);
  const images = await embedImages(output, annotations);

  for (const ann of annotations) {
    if (ann.kind === "image") {
      const embedded = images.get(ann.id);
      if (!embedded) continue;
      const width = ann.width * visual.width;
      const height = ann.height * visual.height;
      const corner = toUserSpace(box, normAngle, {
        x: ann.x * visual.width,
        y: (1 - ann.y) * visual.height - height,
      });
      page.drawImage(embedded, {
        x: corner.x,
        y: corner.y,
        width,
        height,
        rotate: degrees(normAngle),
      });
      continue;
    }

    if (ann.kind === "highlight" || ann.kind === "redact" || ann.kind === "rect") {
      const rect = pdfRectFromVisual(ann.x, ann.y, ann.width, ann.height, box, normAngle);
      if (ann.kind === "highlight") {
        page.drawRectangle({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          color: parseHexColor(ann.color),
          opacity: 0.35,
        });
      } else if (ann.kind === "redact") {
        page.drawRectangle({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          color: rgb(0, 0, 0),
        });
      } else {
        page.drawRectangle({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          borderColor: parseHexColor(ann.color),
          borderWidth: 2,
        });
      }
      continue;
    }

    if (ann.kind === "draw") {
      if (ann.points.length < 2) continue;
      const color = parseHexColor(ann.color);
      for (let i = 1; i < ann.points.length; i += 1) {
        const start = visualToPdf(ann.points[i - 1].x, ann.points[i - 1].y, box, normAngle);
        const end = visualToPdf(ann.points[i].x, ann.points[i].y, box, normAngle);
        page.drawLine({ start, end, thickness: ann.strokeWidth, color });
      }
      continue;
    }

    if (ann.kind === "text") {
      const lines = safeWinAnsi(ann.text).split("\n");
      const lineHeight = ann.size * 1.25;
      const maxWidth = Math.max(24, ...lines.map((line) => font.widthOfTextAtSize(line || " ", ann.size)));
      const totalHeight = lines.length * lineHeight;
      if (ann.cover) {
        const pad = 3;
        const rect = pdfRectFromVisual(
          Math.max(0, ann.x - pad / visual.width),
          Math.max(0, ann.y - pad / visual.height),
          Math.min(1, (maxWidth + pad * 2) / visual.width),
          Math.min(1, (totalHeight + pad * 2) / visual.height),
          box,
          normAngle,
        );
        page.drawRectangle({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          color: rgb(1, 1, 1),
        });
      }
      const color = parseHexColor(ann.color);
      lines.forEach((line, index) => {
        if (!line) return;
        const baselineV = ann.y + ((index + 0.85) * lineHeight) / visual.height;
        const pt = visualToPdf(ann.x, baselineV, box, normAngle);
        page.drawText(line, {
          x: pt.x,
          y: pt.y,
          size: ann.size,
          font,
          color,
          rotate: degrees(normAngle),
        });
      });
    }
  }
}

export async function exportEditedPdf({
  baseBytes,
  extraSources = [],
  pages,
  annotations,
  meta,
  formValues,
  flattenForm = false,
  flattenPage,
}: {
  baseBytes: Uint8Array;
  extraSources?: Uint8Array[];
  pages: PageItem[];
  annotations: Annotation[];
  meta: PdfMeta;
  formValues?: FormFieldValues;
  flattenForm?: boolean;
  flattenPage?: (page: PageItem, pageAnnotations: Annotation[]) => Promise<FlattenedPage>;
}) {
  const sources = await Promise.all([baseBytes, ...extraSources].map(loadPdf));
  const baseDoc = sources[0];
  const hasForm = hasAcroFormFields(baseDoc);
  const hasFormValues = Boolean(formValues && Object.keys(formValues).length > 0);
  const hasAnyRedaction = Boolean(flattenPage && annotations.some((ann) => ann.kind === "redact"));
  const keepsBaseStructure =
    extraSources.length === 0 &&
    !hasAnyRedaction &&
    pages.length === baseDoc.getPageCount() &&
    pages.every((item, index) => item.source.kind === "base" && (item.source.sourceIndex ?? 0) === 0 && item.source.pageIndex === index);

  if (hasForm && !flattenForm && keepsBaseStructure) {
    const font = await baseDoc.embedFont(StandardFonts.Helvetica);
    if (hasFormValues) applyFormEdits(baseDoc, formValues!, font, false);
    for (let index = 0; index < pages.length; index += 1) {
      const item = pages[index];
      const page = baseDoc.getPage(index);
      const baseRot = rotationOf(page);
      const totalRot = normalizeRotation(baseRot + item.rotation);
      if (totalRot !== baseRot) page.setRotation(degrees(totalRot));
      applyCrop(page, item.crop);
      const pageAnnotations = annotations.filter((ann) => ann.pageId === item.id);
      if (pageAnnotations.length > 0) await drawAnnotationsVector(baseDoc, page, pageAnnotations, font);
    }
    applyMeta(baseDoc, meta);
    return baseDoc.save();
  }

  if (hasForm && (hasFormValues || flattenForm)) {
    const baseFont = await baseDoc.embedFont(StandardFonts.Helvetica);
    applyFormEdits(baseDoc, formValues ?? {}, baseFont, true);
  }

  const output = await newPdf();
  const font = await output.embedFont(StandardFonts.Helvetica);

  for (const item of pages) {
    const pageAnnotations = annotations.filter((ann) => ann.pageId === item.id);
    const hasRedaction = pageAnnotations.some((ann) => ann.kind === "redact");

    if (hasRedaction && flattenPage) {
      const flat = await flattenPage(item, pageAnnotations);
      const image = await output.embedJpg(flat.jpegBytes);
      const page = output.addPage([flat.width, flat.height]);
      page.drawImage(image, { x: 0, y: 0, width: flat.width, height: flat.height });
      continue;
    }

    let page: PDFPage;
    if (item.source.kind === "blank") {
      page = output.addPage([item.source.width, item.source.height]);
      if (item.rotation) page.setRotation(degrees(normalizeRotation(item.rotation)));
    } else {
      const doc = sources[item.source.sourceIndex ?? 0];
      if (!doc) continue;
      const [copied] = await output.copyPages(doc, [item.source.pageIndex]);
      page = output.addPage(copied);
      const baseRot = rotationOf(page);
      const totalRot = normalizeRotation(baseRot + item.rotation);
      if (totalRot !== baseRot) page.setRotation(degrees(totalRot));
    }

    applyCrop(page, item.crop);

    if (pageAnnotations.length > 0) {
      await drawAnnotationsVector(output, page, pageAnnotations, font);
    }
  }

  applyMeta(output, meta);
  return output.save();
}
