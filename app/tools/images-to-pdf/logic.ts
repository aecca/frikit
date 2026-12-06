import {
  concatTransformationMatrix,
  drawObject,
  type PDFDocument,
  popGraphicsState,
  pushGraphicsState,
} from "pdf-lib";
import { decodeImage, encodeCanvas, paint } from "~/lib/image";
import { mapLimit } from "~/lib/limit";
import { cleanImage } from "~/lib/metadata";
import { newPdf } from "~/lib/pdf-edit";

export type PageSize = "a4" | "letter" | "image";
export type PageOrientation = "auto" | "portrait" | "landscape";
export type PageSettings = { size: PageSize; orientation: PageOrientation; margin: boolean };
export type Size = { width: number; height: number };
export type Rect = Size & { x: number; y: number };
export type PdfImage = Size & { kind: "jpeg" | "png"; bytes: Uint8Array<ArrayBuffer>; orientation: number };
export type Matrix = [number, number, number, number, number, number];

const paperSizes: Record<Exclude<PageSize, "image">, Size> = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
};

export const marginSize = 72 / 2.54;
const largestPage = 14400;

const quarterTurn = new Map([
  [1, 6],
  [2, 7],
  [3, 8],
  [4, 5],
  [5, 2],
  [6, 3],
  [7, 4],
  [8, 1],
]);

const sofMarkers = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function exifOrientation(view: DataView, start: number, end: number) {
  if (end - start < 14 || view.getUint32(start) !== 0x45786966 || view.getUint16(start + 4) !== 0) return 1;
  const tiff = start + 6;
  const order = view.getUint16(tiff);
  const little = order === 0x4949;
  if ((!little && order !== 0x4d4d) || view.getUint16(tiff + 2, little) !== 42) return 1;
  const directory = tiff + view.getUint32(tiff + 4, little);
  if (directory + 2 > end) return 1;
  const count = view.getUint16(directory, little);
  for (let index = 0; index < count; index += 1) {
    const entry = directory + 2 + index * 12;
    if (entry + 12 > end) return 1;
    if (view.getUint16(entry, little) === 0x0112) {
      const value = view.getUint16(entry + 8, little);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}

export function readJpegInfo(bytes: Uint8Array) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let orientation = 1;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) return null;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      offset += 2;
      continue;
    }
    const length = view.getUint16(offset + 2);
    const end = offset + 2 + length;
    if (length < 2 || end > bytes.length) return null;
    if (marker === 0xe1 && orientation === 1) orientation = exifOrientation(view, offset + 4, end);
    if (sofMarkers.has(marker)) {
      if (length < 8) return null;
      const height = view.getUint16(offset + 5);
      const width = view.getUint16(offset + 7);
      return width > 0 && height > 0 ? { width, height, orientation } : null;
    }
    offset = end;
  }
  return null;
}

export function readPngSize(bytes: Uint8Array) {
  if (bytes.length < 24 || pngSignature.some((byte, index) => bytes[index] !== byte)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(12) !== 0x49484452) return null;
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

export function shownSize(image: Size & { orientation: number }): Size {
  return image.orientation >= 5
    ? { width: image.height, height: image.width }
    : { width: image.width, height: image.height };
}

export function turnOrientation(orientation: number, turns: number) {
  let turned = orientation;
  for (let turn = 0; turn < ((turns % 4) + 4) % 4; turn += 1) turned = quarterTurn.get(turned) ?? 1;
  return turned;
}

function paperFor(image: Size, size: Exclude<PageSize, "image">, orientation: PageOrientation): Size {
  const paper = paperSizes[size];
  const landscape = orientation === "landscape" || (orientation === "auto" && image.width > image.height);
  return landscape ? { width: paper.height, height: paper.width } : { ...paper };
}

export function pageLayout(image: Size, { size, orientation, margin }: PageSettings): { page: Size; image: Rect } {
  if (size === "image") {
    const scale = Math.min(1, largestPage / Math.max(image.width, image.height));
    const page = { width: image.width * scale, height: image.height * scale };
    return { page, image: { x: 0, y: 0, ...page } };
  }
  const page = paperFor(image, size, orientation);
  const inset = margin ? marginSize : 0;
  const scale = Math.min((page.width - 2 * inset) / image.width, (page.height - 2 * inset) / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return { page, image: { x: (page.width - width) / 2, y: (page.height - height) / 2, width, height } };
}

export function imageMatrix(orientation: number, rect: Rect): Matrix {
  const { x, y, width, height } = rect;
  if (orientation === 2) return [-width, 0, 0, height, x + width, y];
  if (orientation === 3) return [-width, 0, 0, -height, x + width, y + height];
  if (orientation === 4) return [width, 0, 0, -height, x, y + height];
  if (orientation === 5) return [0, -height, -width, 0, x + width, y + height];
  if (orientation === 6) return [0, -height, width, 0, x, y + height];
  if (orientation === 7) return [0, height, width, 0, x, y];
  if (orientation === 8) return [0, height, -width, 0, x + width, y];
  return [width, 0, 0, height, x, y];
}

async function convertToJpeg(file: File): Promise<PdfImage> {
  const bitmap = await decodeImage(file);
  try {
    const canvas = paint(bitmap, bitmap.width, bitmap.height, "#ffffff");
    try {
      const blob = await encodeCanvas(canvas, "jpeg", 0.92);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      return { kind: "jpeg", bytes, width: bitmap.width, height: bitmap.height, orientation: 1 };
    } finally {
      canvas.width = 0;
    }
  } finally {
    bitmap.close();
  }
}

export async function prepareImage(file: File): Promise<PdfImage> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const jpeg = readJpegInfo(bytes);
  if (jpeg) return { kind: "jpeg", bytes: cleanImage(bytes) ?? bytes, ...jpeg };
  const png = readPngSize(bytes);
  if (png) return { kind: "png", bytes, ...png, orientation: 1 };
  return convertToJpeg(file);
}

async function embed(document: PDFDocument, image: PdfImage) {
  try {
    return image.kind === "jpeg" ? await document.embedJpg(image.bytes) : await document.embedPng(image.bytes);
  } catch {
    return null;
  }
}

export async function imagesToPdf(images: PdfImage[], settings: PageSettings) {
  const document = await newPdf();
  const skipped: number[] = [];
  await mapLimit(images, 1, async (image, index) => {
    const embedded = await embed(document, image);
    if (!embedded) {
      skipped.push(index);
      return;
    }
    const shown = shownSize({ width: embedded.width, height: embedded.height, orientation: image.orientation });
    const layout = pageLayout(shown, settings);
    const page = document.addPage([layout.page.width, layout.page.height]);
    const name = page.node.newXObject("Image", embedded.ref);
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(...imageMatrix(image.orientation, layout.image)),
      drawObject(name),
      popGraphicsState(),
    );
  });
  return { bytes: await document.save(), pages: images.length - skipped.length, skipped };
}
