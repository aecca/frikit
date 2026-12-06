import { type Crop, drawCrop } from "~/lib/crop";
import type { Size } from "~/lib/geometry";
import { decodeImage, encodeCanvas, paint, scaleSteps } from "~/lib/image";
import { cutLine, type Output, photoPixels, photoSheetGrid, sourceRegion, withJpegDpi } from "./logic";

function release(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

async function renderPhoto(file: Blob, crop: Crop, preview: Size, photo: Size, fill: string) {
  const bitmap = await decodeImage(file);
  let current = document.createElement("canvas");
  try {
    const source = { width: bitmap.width, height: bitmap.height };
    const region = sourceRegion(crop, preview, source, photo.width / photo.height);
    const rounded = { width: Math.round(region.width), height: Math.round(region.height) };
    const [first, ...rest] = scaleSteps(rounded, photoPixels(photo));
    current.width = first.width;
    current.height = first.height;
    const context = current.getContext("2d");
    if (!context) throw new Error("Canvas is not available");
    context.fillStyle = fill;
    context.fillRect(0, 0, first.width, first.height);
    context.scale(first.width / region.width, first.height / region.height);
    drawCrop(context, bitmap, { ...crop, ...region });
    for (const step of rest) {
      const next = paint(current, step.width, step.height);
      release(current);
      current = next;
    }
    return current;
  } catch (error) {
    release(current);
    throw error;
  } finally {
    bitmap.close();
  }
}

async function jpegBytes(canvas: HTMLCanvasElement) {
  const blob = await encodeCanvas(canvas, "jpeg", 0.92);
  return withJpegDpi(new Uint8Array(await blob.arrayBuffer()));
}

function jpegBlob(bytes: Uint8Array<ArrayBuffer>) {
  return new Blob([bytes], { type: "image/jpeg" });
}

function sheetCanvas(photo: HTMLCanvasElement, size: Size) {
  const grid = photoSheetGrid(size);
  const canvas = document.createElement("canvas");
  canvas.width = grid.sheet.width;
  canvas.height = grid.sheet.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  const gray = Math.round(cutLine.gray * 255);
  context.fillStyle = `rgb(${gray} ${gray} ${gray})`;
  for (const line of grid.lines) context.fillRect(line.x, line.y, line.width, line.height);
  for (const spot of grid.photos) context.drawImage(photo, spot.x, spot.y);
  return canvas;
}

export function warmUp() {
  return import("./pdf").then(
    () => undefined,
    () => undefined,
  );
}

export async function shownCutout(cutout: Blob, preview: Size) {
  const bitmap = await decodeImage(cutout);
  const canvas = paint(bitmap, preview.width, preview.height);
  bitmap.close();
  try {
    return await encodeCanvas(canvas, "png");
  } finally {
    release(canvas);
  }
}

export async function makeFile(output: Output, file: Blob, crop: Crop, preview: Size, size: Size, fill = "#ffffff") {
  const photo = await renderPhoto(file, crop, preview, size, fill);
  try {
    if (output === "single") return jpegBlob(await jpegBytes(photo));
    if (output === "a4") {
      const { sheetPdf } = await import("./pdf");
      return await sheetPdf(await jpegBytes(photo), size);
    }
    const sheet = sheetCanvas(photo, size);
    try {
      return jpegBlob(await jpegBytes(sheet));
    } finally {
      release(sheet);
    }
  } finally {
    release(photo);
  }
}
