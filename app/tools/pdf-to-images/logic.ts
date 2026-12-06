import type { PDFDocumentProxy } from "pdfjs-dist";
import { baseName } from "~/lib/files";
import { encodeCanvas, imageFormats } from "~/lib/image";
import { renderPage } from "~/lib/pdf";

export type PageFormat = "jpeg" | "png";
export type PageQuality = "normal" | "high";

export const qualityDpi: Record<PageQuality, number> = { normal: 150, high: 300 };

const maxPixels = 16_777_216;
const maxSide = 16_384;

export function renderScale(width: number, height: number, dpi: number) {
  return Math.min(dpi / 72, Math.sqrt(maxPixels / (width * height)), maxSide / Math.max(width, height));
}

export function imageSize(size: { width: number; height: number }, quality: PageQuality) {
  const scale = renderScale(size.width, size.height, qualityDpi[quality]);
  return { width: Math.ceil(size.width * scale), height: Math.ceil(size.height * scale) };
}

export function imageName(fileName: string, page: number, pages: number, format: PageFormat) {
  const { extension } = imageFormats[format];
  return pages === 1 ? `${baseName(fileName)}.${extension}` : `${baseName(fileName)}-${page}.${extension}`;
}

export function zipName(fileName: string) {
  return `${baseName(fileName)}.zip`;
}

export async function pageImage(
  document: PDFDocumentProxy,
  page: number,
  size: { width: number; height: number },
  format: PageFormat,
  quality: PageQuality,
) {
  const canvas = await renderPage(document, page, { scale: renderScale(size.width, size.height, qualityDpi[quality]) });
  try {
    return await encodeCanvas(canvas, format, format === "jpeg" ? 0.92 : undefined);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
