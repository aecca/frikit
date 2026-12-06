import type { Size } from "~/lib/geometry";
import { decodeImage, encodeCanvas, fitWithin, type ImageFormat, imageFormats, UnsupportedFormatError } from "~/lib/image";
import { type Kind, markSize, placeMark, type Position, radians, textHeight, tileCenters, turnedSize } from "./logic";

export type Ink = "white" | "black";

export type Mark =
  | { kind: "text"; text: string; ink: Ink; width: number }
  | { kind: "logo"; image: CanvasImageSource; width: number; height: number };

export type Look = { position: Position; tiled: boolean; scale: number; opacity: number; rotation: number };

const family = '"Instrument Sans Variable", ui-sans-serif, system-ui, sans-serif';
const quality = 0.92;
const previewSide = 1600;

function font(size: number) {
  return `600 ${size}px ${family}`;
}

export function loadFont() {
  return document.fonts.load(font(textHeight)).then(
    () => undefined,
    () => undefined,
  );
}

export function textMark(text: string, ink: Ink): Mark | undefined {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return undefined;
  context.font = font(textHeight);
  return { kind: "text", text: trimmed, ink, width: Math.max(1, context.measureText(trimmed).width) };
}

function naturalSize(mark: Mark): Size {
  return mark.kind === "text" ? { width: mark.width, height: textHeight } : { width: mark.width, height: mark.height };
}

function drawOne(context: CanvasRenderingContext2D, mark: Mark, x: number, y: number, size: Size) {
  if (mark.kind === "logo") {
    context.drawImage(mark.image, x, y, size.width, size.height);
    return;
  }
  const fontSize = size.height;
  context.font = font(fontSize);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = mark.ink === "white" ? "#ffffff" : "#000000";
  if (mark.ink === "white") {
    context.shadowColor = "rgb(0 0 0 / 0.35)";
    context.shadowBlur = fontSize * 0.12;
    context.shadowOffsetY = fontSize * 0.02;
  }
  context.fillText(mark.text, x + size.width / 2, y + size.height / 2, size.width);
  context.shadowColor = "transparent";
}

function drawMark(context: CanvasRenderingContext2D, image: Size, mark: Mark, look: Look) {
  const kind: Kind = mark.kind;
  const angle = radians(look.rotation);
  const size = markSize(image, naturalSize(mark), kind, look.scale, look.tiled ? 0 : angle);
  context.save();
  context.globalAlpha = look.opacity;
  if (look.tiled) {
    context.translate(image.width / 2, image.height / 2);
    context.rotate(angle);
    for (const center of tileCenters(image, size, angle)) {
      drawOne(context, mark, center.x - size.width / 2, center.y - size.height / 2, size);
    }
  } else {
    const box = turnedSize(size, angle);
    const { x, y } = placeMark(image, box, look.position);
    context.translate(x + box.width / 2, y + box.height / 2);
    context.rotate(angle);
    drawOne(context, mark, -size.width / 2, -size.height / 2, size);
  }
  context.restore();
}

export function drawPicture(canvas: HTMLCanvasElement, source: CanvasImageSource, image: Size, mark: Mark | undefined, look: Look) {
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available");
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, image.width, image.height);
  if (mark) drawMark(context, image, mark, look);
  return context;
}

async function encode(canvas: HTMLCanvasElement, format: ImageFormat): Promise<{ blob: Blob; format: ImageFormat }> {
  try {
    return { blob: await encodeCanvas(canvas, format, imageFormats[format].lossy ? quality : undefined), format };
  } catch (error) {
    if (!(error instanceof UnsupportedFormatError)) throw error;
    return { blob: await encodeCanvas(canvas, "jpeg", quality), format: "jpeg" };
  }
}

export async function watermark(file: File, mark: Mark, look: Look, format: ImageFormat) {
  const bitmap = await decodeImage(file);
  const canvas = document.createElement("canvas");
  try {
    const context = drawPicture(canvas, bitmap, { width: bitmap.width, height: bitmap.height }, undefined, look);
    if (format === "jpeg") {
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.globalCompositeOperation = "source-over";
    }
    drawMark(context, { width: canvas.width, height: canvas.height }, mark, look);
    return await encode(canvas, format);
  } finally {
    bitmap.close();
    canvas.width = 0;
  }
}

export async function previewImage(file: File) {
  const bitmap = await decodeImage(file);
  const source = { width: bitmap.width, height: bitmap.height };
  const size = fitWithin(source.width, source.height, previewSide, previewSide);
  try {
    const small = await createImageBitmap(bitmap, { resizeWidth: size.width, resizeHeight: size.height, resizeQuality: "high" });
    return { bitmap: small, size, source };
  } finally {
    bitmap.close();
  }
}

export async function loadLogo(file: File, url: string): Promise<{ image: CanvasImageSource; width: number; height: number }> {
  if (file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) {
    const image = new Image();
    image.src = url;
    await image.decode();
    return { image, width: image.naturalWidth || 1, height: image.naturalHeight || 1 };
  }
  const bitmap = await decodeImage(file);
  return { image: bitmap, width: bitmap.width, height: bitmap.height };
}
