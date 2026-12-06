import { PDFArray, PDFDict, PDFDocument, type PDFFont, PDFName, PDFNull, type PDFObject, type PDFPage, PDFRef, PDFStream } from "pdf-lib";
import { baseName } from "./files";
import type { Box, Size } from "./geometry";
import type { PdfProblem } from "./pdf-problems";

export class PdfLoadError extends Error {
  problem: PdfProblem;

  constructor(problem: PdfProblem) {
    super(problem);
    this.problem = problem;
  }
}

export async function loadPdf(bytes: Uint8Array) {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (error) {
    throw new PdfLoadError(error instanceof Error && /encrypted/i.test(error.message) ? "protected" : "broken");
  }
}

export function newPdf() {
  return PDFDocument.create({ updateMetadata: false });
}

export function problemOf(error: unknown): PdfProblem {
  return error instanceof PdfLoadError ? error.problem : "broken";
}

const parentKey = PDFName.of("Parent");
const markedDocuments = new WeakSet<PDFDocument>();
const pageMarkers = new Set<PDFName>();

function pageMarker(index: number) {
  const marker = PDFName.of(`FrikitPage${index}`);
  pageMarkers.add(marker);
  return marker;
}

function rewrite(document: PDFDocument, pages: PDFDict[], replace: (value: PDFObject) => PDFObject | undefined) {
  const roots = new Set<PDFObject>(pages);
  const seen = new Set<PDFObject>();
  const pending: PDFObject[] = [...pages];
  const follow = (value: PDFObject) => {
    const target = value instanceof PDFRef ? document.context.lookup(value) : value;
    if (target instanceof PDFDict || target instanceof PDFArray || target instanceof PDFStream) pending.push(target);
  };
  for (let object = pending.pop(); object; object = pending.pop()) {
    if (seen.has(object)) continue;
    seen.add(object);
    if (object instanceof PDFArray) {
      for (let index = 0; index < object.size(); index += 1) {
        const value = object.get(index);
        const next = replace(value);
        if (next) object.set(index, next);
        else follow(value);
      }
      continue;
    }
    const dict = object instanceof PDFStream ? object.dict : object;
    if (!(dict instanceof PDFDict)) continue;
    for (const [key, value] of dict.entries()) {
      if (key === parentKey && roots.has(dict)) continue;
      const next = replace(value);
      if (next) dict.set(key, next);
      else follow(value);
    }
  }
}

function markPageLinks(document: PDFDocument) {
  const pages = document.getPages();
  const indexOf = new Map(pages.map((page, index) => [page.ref, index]));
  const treeNodes = new Set<PDFRef>();
  for (const page of pages) {
    let parent = page.node.get(parentKey);
    while (parent instanceof PDFRef && !treeNodes.has(parent)) {
      treeNodes.add(parent);
      const node = document.context.lookup(parent);
      parent = node instanceof PDFDict ? node.get(parentKey) : undefined;
    }
  }
  rewrite(
    document,
    pages.map((page) => page.node),
    (value) => {
      if (!(value instanceof PDFRef)) return undefined;
      const index = indexOf.get(value);
      if (index !== undefined) return pageMarker(index);
      return treeNodes.has(value) ? PDFNull : undefined;
    },
  );
}

function linkPages(output: PDFDocument, pages: readonly PDFPage[], indices: readonly number[]) {
  const refs = new Map<PDFName, PDFRef>();
  indices.forEach((index, position) => {
    const marker = pageMarker(index);
    if (!refs.has(marker)) refs.set(marker, pages[position].ref);
  });
  rewrite(
    output,
    pages.map((page) => page.node),
    (value) => (value instanceof PDFName && pageMarkers.has(value) ? (refs.get(value) ?? PDFNull) : undefined),
  );
}

export async function copyPagesWithLinks(output: PDFDocument, source: PDFDocument, indices: readonly number[]) {
  if (!markedDocuments.has(source)) {
    markPageLinks(source);
    markedDocuments.add(source);
  }
  const pages = await output.copyPages(source, [...indices]);
  linkPages(output, pages, indices);
  return pages;
}

export async function editProblem(data: Uint8Array) {
  try {
    await loadPdf(data);
    return undefined;
  } catch (error) {
    return problemOf(error);
  }
}

export function pdfBlob(bytes: Uint8Array) {
  return new Blob([bytes.slice()], { type: "application/pdf" });
}

export function pdfName(fileName: string, suffix: string) {
  return `${baseName(fileName)}-${suffix}.pdf`;
}

export function normalizeRotation(angle: number) {
  return Number.isInteger(angle / 90) ? ((angle % 360) + 360) % 360 : 0;
}

export function rotationOf(page: PDFPage) {
  try {
    return normalizeRotation(page.getRotation().angle);
  } catch {
    return 0;
  }
}

function upright(box: Box): Box {
  return {
    x: Math.min(box.x, box.x + box.width),
    y: Math.min(box.y, box.y + box.height),
    width: Math.abs(box.width),
    height: Math.abs(box.height),
  };
}

export function visibleBox(media: Box, crop: Box): Box {
  const a = upright(media);
  const b = upright(crop);
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const top = Math.min(a.y + a.height, b.y + b.height);
  return right > x && top > y ? { x, y, width: right - x, height: top - y } : a;
}

export function pageFrame(page: PDFPage) {
  return { box: visibleBox(page.getMediaBox(), page.getCropBox()), angle: page.getRotation().angle };
}

export function shownSize(box: Box, angle: number): Size {
  return normalizeRotation(angle) % 180 === 0
    ? { width: box.width, height: box.height }
    : { width: box.height, height: box.width };
}

export function textWidth(font: PDFFont, text: string, size: number) {
  return [...text].reduce((total, character) => total + font.widthOfTextAtSize(character, size), 0);
}
