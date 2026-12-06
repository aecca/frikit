import type { PdfPages } from "~/components/pdf-pages";
import type { Size } from "~/lib/geometry";
import { renderPage } from "~/lib/pdf";
import { normalizeRotation } from "~/lib/pdf-edit";
import type { EncodedImage } from "./document";
import { type Annotation, clampCrop, type CropMargins, type FlattenedPage, type PageItem, type TextAnnotation } from "./logic";

export type SourcePages = readonly (PdfPages | undefined)[];

type Painter = { context: CanvasRenderingContext2D; width: number; height: number; scale: number; images: Map<string, HTMLImageElement> };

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

async function loadImages(annotations: Annotation[]) {
  const loaded = await Promise.all(
    annotations.map((annotation) =>
      annotation.kind === "image" ? loadImage(annotation.dataUrl).then((image) => [annotation.id, image] as const, () => null) : null,
    ),
  );
  return new Map(loaded.filter((entry) => entry !== null));
}

function paintText({ context, width, height, scale }: Painter, text: TextAnnotation) {
  const size = text.size * scale;
  const lineHeight = size * 1.25;
  const pad = 3 * scale;
  const lines = text.text.split("\n");
  context.font = `${size}px Helvetica, Arial, sans-serif`;
  const widest = Math.max(24 * scale, ...lines.map((line) => context.measureText(line).width));
  if (text.cover) {
    context.fillStyle = "#ffffff";
    context.fillRect(text.x * width - pad, text.y * height - pad, widest + pad * 2, lines.length * lineHeight + pad * 2);
  }
  context.fillStyle = text.color;
  context.textBaseline = "top";
  lines.forEach((line, index) => context.fillText(line, text.x * width, text.y * height + index * lineHeight));
}

function paintAnnotation(painter: Painter, annotation: Annotation) {
  const { context, width, height, scale } = painter;
  if (annotation.kind === "text") return paintText(painter, annotation);
  if (annotation.kind === "draw") {
    if (annotation.points.length < 2) return;
    context.strokeStyle = annotation.color;
    context.lineWidth = annotation.strokeWidth * scale;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    annotation.points.forEach((point, index) =>
      index === 0 ? context.moveTo(point.x * width, point.y * height) : context.lineTo(point.x * width, point.y * height),
    );
    context.stroke();
    return;
  }
  const box = [annotation.x * width, annotation.y * height, annotation.width * width, annotation.height * height] as const;
  if (annotation.kind === "image") {
    const image = painter.images.get(annotation.id);
    if (image) context.drawImage(image, ...box);
  } else if (annotation.kind === "highlight") {
    context.save();
    context.globalAlpha = 0.35;
    context.fillStyle = annotation.color;
    context.fillRect(...box);
    context.restore();
  } else if (annotation.kind === "redact") {
    context.fillStyle = "#000000";
    context.fillRect(...box);
  } else {
    context.strokeStyle = annotation.color;
    context.lineWidth = 2 * scale;
    context.strokeRect(...box);
  }
}

function cropped(stage: HTMLCanvasElement, crop: CropMargins, scale: number, size: Size) {
  if (crop.top + crop.right + crop.bottom + crop.left === 0) return stage;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round((size.width - crop.left - crop.right) * scale));
  canvas.height = Math.max(1, Math.round((size.height - crop.top - crop.bottom) * scale));
  canvas.getContext("2d")?.drawImage(stage, crop.left * scale, crop.top * scale, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
  stage.width = 0;
  stage.height = 0;
  return canvas;
}

export async function flattenPage(sources: SourcePages, item: PageItem, annotations: Annotation[]): Promise<FlattenedPage> {
  const size = pageSize(item, sources);
  const crop = clampCrop(item.crop, size.width, size.height);
  const scale = Math.min(2.2, Math.sqrt(6_000_000 / Math.max(1, size.width * size.height)));
  const { pages, index } = sourceOf(item, sources);
  const [base, images] = await Promise.all([pages ? renderPage(pages.document, index + 1, { scale }) : null, loadImages(annotations)]);
  const stage = document.createElement("canvas");
  stage.width = Math.max(1, Math.round(size.width * scale));
  stage.height = Math.max(1, Math.round(size.height * scale));
  const context = stage.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, stage.width, stage.height);
  if (base) {
    context.save();
    context.translate(stage.width / 2, stage.height / 2);
    context.rotate((normalizeRotation(item.rotation) * Math.PI) / 180);
    context.drawImage(base, -base.width / 2, -base.height / 2);
    context.restore();
    base.width = 0;
    base.height = 0;
  }
  const painter: Painter = { context, width: stage.width, height: stage.height, scale, images };
  for (const annotation of annotations) paintAnnotation(painter, annotation);
  const output = cropped(stage, crop, scale, size);
  const blob = await new Promise<Blob | null>((resolve) => output.toBlob(resolve, "image/jpeg", 0.92));
  output.width = 0;
  output.height = 0;
  if (!blob) throw new Error("Failed to encode page");
  return { jpegBytes: new Uint8Array(await blob.arrayBuffer()), width: size.width - crop.left - crop.right, height: size.height - crop.top - crop.bottom };
}
