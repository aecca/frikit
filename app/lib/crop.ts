import type { Box, Size } from "./geometry";
import { decodeImage, encodeCanvas, fitWithin, formatOfType, paint } from "./image";

type Rotation = 0 | 90 | 180 | 270;
export type Crop = Box & { rotation: Rotation; flipX: boolean; flipY: boolean };

const previewLimit = 2048;

export function shownSize(size: Size, rotation: Rotation): Size {
  return rotation % 180 === 0 ? size : { width: size.height, height: size.width };
}

export async function openImage(file: Blob) {
  const bitmap = await decodeImage(file);
  let canvas: HTMLCanvasElement | undefined;
  try {
    const source = { width: bitmap.width, height: bitmap.height };
    const preview = fitWithin(source.width, source.height, previewLimit, previewLimit);
    canvas = paint(bitmap, preview.width, preview.height);
    const blob = await encodeCanvas(canvas, formatOfType(file.type) === "jpeg" ? "jpeg" : "png", 0.9);
    return { source, preview, blob };
  } finally {
    bitmap.close();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

export function drawCrop(context: CanvasRenderingContext2D, image: ImageBitmap, area: Crop) {
  const source = { width: image.width, height: image.height };
  const shown = shownSize(source, area.rotation);
  context.imageSmoothingQuality = "high";
  context.translate(shown.width / 2 - area.x, shown.height / 2 - area.y);
  context.scale(area.flipX ? -1 : 1, area.flipY ? -1 : 1);
  context.rotate((area.rotation * Math.PI) / 180);
  context.drawImage(image, -source.width / 2, -source.height / 2);
}
