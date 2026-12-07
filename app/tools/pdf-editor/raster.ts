import type { PdfPages } from "~/components/pdf-pages";
import type { Size } from "~/lib/geometry";
import { normalizeRotation } from "~/lib/pdf-edit";
import type { EncodedImage } from "./document";
import type { PageItem } from "./logic";

export type SourcePages = readonly (PdfPages | undefined)[];

const fallbackSize: Size = { width: 595, height: 842 };

export function sourceOf(page: PageItem, sources: SourcePages) {
  return page.source.kind === "base" ? { pages: sources[page.source.sourceIndex ?? 0], index: page.source.pageIndex } : { pages: undefined, index: 0 };
}

export function pageSize(page: PageItem, sources: SourcePages): Size {
  const { pages, index } = sourceOf(page, sources);
  const base = page.source.kind === "blank" ? page.source : (pages?.sizes[index] ?? fallbackSize);
  return normalizeRotation(page.rotation) % 180 === 0 ? { width: base.width, height: base.height } : { width: base.height, height: base.width };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Image load failed"));
    image.src = src;
  });
}

export async function encodeImage(file: File): Promise<EncodedImage> {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const scale = Math.min(1, 1600 / Math.max(1, image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(image, 0, 0, width, height);
    const mime = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
    const dataUrl = canvas.toDataURL(mime, 0.9);
    canvas.width = 0;
    canvas.height = 0;
    return { dataUrl, mime, width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}
