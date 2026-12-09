import encodeJpeg from "@jsquash/jpeg/encode";
import resize, { initResize } from "@jsquash/resize";
import * as mupdf from "mupdf";
import { mapLimit } from "~/lib/limit";
import { pageCount, saveDocument, withDocument } from "./document";
import type { CompressLevel } from "./types";

type Settings = { dpi: number; quality: number; resampleAbove: number; reencodeJpeg: boolean };

const compressSettings: Record<CompressLevel, Settings> = {
  recommended: { dpi: 150, quality: 75, resampleAbove: 1.5, reencodeJpeg: false },
  strong: { dpi: 100, quality: 60, resampleAbove: 1.2, reencodeJpeg: true },
};

type Size = { width: number; height: number };

const resampleAbove = 1.5;
const losslessGain = 0.5;
const reencodeGain = 0.85;
const smallestStream = 8192;
const grayTolerance = 16;
const grayOutliers = 0.0005;
const smallestGain = 0.99;

export function resampledSize(pixels: Size, shown: Size, dpi: number, above = resampleAbove): Size | null {
  if (shown.width < 1 || shown.height < 1) return null;
  const effective = Math.min(pixels.width / (shown.width / 72), pixels.height / (shown.height / 72));
  if (effective <= dpi * above) return null;
  const scale = dpi / effective;
  return { width: Math.max(1, Math.round(pixels.width * scale)), height: Math.max(1, Math.round(pixels.height * scale)) };
}

function measureImages(document: mupdf.PDFDocument, onPage: (done: number, total: number) => void) {
  const shown = new Map<number, Size & { image: mupdf.Image }>();
  const total = pageCount(document);
  for (let index = 0; index < total; index += 1) {
    const page = document.loadPage(index);
    const device = new mupdf.Device({
      fillImage(image, ctm) {
        const width = Math.hypot(ctm[0], ctm[1]);
        const height = Math.hypot(ctm[2], ctm[3]);
        const known = shown.get(image.pointer);
        if (known) {
          known.width = Math.max(known.width, width);
          known.height = Math.max(known.height, height);
          image.destroy();
        } else {
          shown.set(image.pointer, { width, height, image });
        }
      },
    });
    try {
      page.run(device, mupdf.Matrix.identity);
      device.close();
    } finally {
      device.destroy();
      page.destroy();
    }
    onPage(index + 1, total);
  }
  return shown;
}

function filters(ref: mupdf.PDFObject) {
  const filter = ref.get("Filter");
  if (filter.isName()) return [filter.asName()];
  const names: string[] = [];
  if (filter.isArray()) filter.forEach((value) => names.push(value.isName() ? value.asName() : ""));
  return names;
}

function imageObjects(document: mupdf.PDFDocument) {
  const refs: mupdf.PDFObject[] = [];
  for (let number = 1; number < document.countObjects(); number += 1) {
    const ref = document.newIndirect(number);
    if (ref.isStream() && ref.get("Subtype").asName() === "Image") refs.push(ref);
  }
  return refs;
}

function rewritable(ref: mupdf.PDFObject, image: mupdf.Image) {
  if (image.getImageMask() || image.getBitsPerComponent() < 8) return false;
  if (filters(ref).some((name) => name === "JBIG2Decode" || name === "CCITTFaxDecode")) return false;
  if (ref.get("Mask").isArray()) return false;
  const smask = ref.get("SMask");
  if (!smask.isNull() && !smask.get("Matte").isNull()) return false;
  const space = image.getColorSpace();
  if (!space) return false;
  return space.isRGB() || space.isGray() || space.isIndexed();
}

function rgbaOf(pixmap: mupdf.Pixmap) {
  const width = pixmap.getWidth();
  const height = pixmap.getHeight();
  const channels = pixmap.getNumberOfComponents();
  const stride = pixmap.getStride();
  const samples = pixmap.getPixels();
  const rgba = new Uint8ClampedArray(width * height * 4);
  let colored = 0;
  for (let y = 0; y < height; y += 1) {
    let source = y * stride;
    let target = y * width * 4;
    for (let x = 0; x < width; x += 1) {
      const red = samples[source];
      const green = channels === 1 ? red : samples[source + 1];
      const blue = channels === 1 ? red : samples[source + 2];
      if (Math.max(red, green, blue) - Math.min(red, green, blue) > grayTolerance) colored += 1;
      rgba[target] = red;
      rgba[target + 1] = green;
      rgba[target + 2] = blue;
      rgba[target + 3] = 255;
      source += channels;
      target += 4;
    }
  }
  return { image: { data: rgba, width, height, colorSpace: "srgb" } as ImageData, gray: colored <= width * height * grayOutliers };
}

function rawLength(ref: mupdf.PDFObject) {
  const raw = ref.readRawStream();
  try {
    return raw.getLength();
  } finally {
    raw.destroy();
  }
}

async function recompress(ref: mupdf.PDFObject, image: mupdf.Image, shown: Size, { dpi, quality, resampleAbove: above, reencodeJpeg }: Settings) {
  const size = resampledSize({ width: image.getWidth(), height: image.getHeight() }, shown, dpi, above);
  const lossless = !filters(ref).some((name) => name === "DCTDecode" || name === "JPXDecode");
  if (!size && !lossless && !reencodeJpeg) return;
  const before = rawLength(ref);
  if (before < smallestStream) return;
  const pixmap = image.toPixmap();
  let pixels: ReturnType<typeof rgbaOf>;
  try {
    const space = pixmap.getColorSpace();
    if (pixmap.getAlpha() || !space || !(space.isRGB() || space.isGray())) return;
    pixels = rgbaOf(pixmap);
  } finally {
    pixmap.destroy();
  }
  const resized = size ? await resize(pixels.image, { ...size, method: "lanczos3" }) : pixels.image;
  const jpeg = new Uint8Array(await encodeJpeg(resized, { quality, color_space: pixels.gray ? 1 : 3 }));
  if (jpeg.length >= before * (lossless ? losslessGain : size ? 1 : reencodeGain)) return;
  const space = ref.get("ColorSpace");
  const indexed = image.getColorSpace()?.isIndexed() ?? false;
  ref.writeRawStream(jpeg);
  ref.put("Filter", "DCTDecode");
  ref.delete("DecodeParms");
  ref.delete("Decode");
  ref.delete("SMaskInData");
  ref.put("Width", resized.width);
  ref.put("Height", resized.height);
  ref.put("BitsPerComponent", 8);
  if (pixels.gray) ref.put("ColorSpace", "DeviceGray");
  else if (indexed) ref.put("ColorSpace", space.get(1));
}

async function recompressObject(
  document: mupdf.PDFDocument,
  ref: mupdf.PDFObject,
  shown: Map<number, Size>,
  settings: Settings,
) {
  let image: mupdf.Image;
  try {
    image = document.loadImage(ref);
  } catch {
    return;
  }
  try {
    const display = shown.get(image.pointer);
    if (display && rewritable(ref, image)) await recompress(ref, image, display, settings);
  } catch {
    return;
  } finally {
    image.destroy();
  }
}

function hasFormFields(document: mupdf.PDFDocument) {
  return document.getTrailer().get("Root", "AcroForm", "Fields").length > 0;
}

function subsetFonts(document: mupdf.PDFDocument) {
  if (hasFormFields(document)) return;
  try {
    document.subsetFonts();
  } catch {
    return;
  }
}

export async function loadCodecs() {
  await Promise.all([encodeJpeg(new ImageData(1, 1)), initResize()]);
  return null;
}

export function compressPdf(data: Uint8Array, level: CompressLevel, onProgress: (value: number) => void = () => {}) {
  const settings = compressSettings[level];
  return withDocument(data, undefined, async (document) => {
    const shown = measureImages(document, (done, total) => onProgress((0.1 * done) / total));
    try {
      const refs = imageObjects(document);
      await mapLimit(refs, 1, async (ref, index) => {
        await recompressObject(document, ref, shown, settings);
        onProgress(0.1 + (0.85 * (index + 1)) / refs.length);
      });
    } finally {
      for (const { image } of shown.values()) image.destroy();
    }
    subsetFonts(document);
    const output = saveDocument(document, { garbage: "deduplicate", compress: "yes", objstms: "yes" });
    onProgress(1);
    return output.length < data.length * smallestGain ? output : null;
  });
}
