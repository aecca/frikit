import { decodeImage, fitWithin, paint } from "./image";

export async function pngLogo(file: Blob) {
  const bitmap = await decodeImage(file);
  try {
    const size = fitWithin(bitmap.width, bitmap.height, 480, 480);
    return paint(bitmap, size.width, size.height).toDataURL("image/png");
  } finally {
    bitmap.close();
  }
}
