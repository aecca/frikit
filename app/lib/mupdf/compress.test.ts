import { readFileSync } from "node:fs";
import { init as initJpeg } from "@jsquash/jpeg/encode";
import { initResize } from "@jsquash/resize";
import * as mupdf from "mupdf";
import { beforeAll, describe, expect, it } from "vitest";
import { compressPdf, resampledSize } from "./compress";
import { protectPdf } from "./document";

beforeAll(async () => {
  const jsquash = `${process.cwd()}/node_modules/@jsquash`;
  await initJpeg((await WebAssembly.compile(readFileSync(`${jsquash}/jpeg/codec/enc/mozjpeg_enc.wasm`))) as never);
  await initResize(readFileSync(`${jsquash}/resize/lib/resize/pkg/squoosh_resize_bg.wasm`));
});

function photoPdf({ gray = false, pages = 1 } = {}) {
  const document = new mupdf.PDFDocument();
  const size = 1600;
  const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, size, size], false);
  const pixels = pixmap.getPixels();
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const at = (y * size + x) * 3;
      const noise = ((x * 7919 + y * 104729) % 23) - 11;
      const red = Math.max(0, Math.min(255, (x / size) * 255 + noise));
      pixels[at] = red;
      pixels[at + 1] = gray ? red : Math.max(0, Math.min(255, (y / size) * 255 + noise));
      pixels[at + 2] = gray ? red : 128;
    }
  }
  const image = document.addImage(new mupdf.Image(pixmap));
  const resources = document.addObject({ XObject: { Photo: image } });
  for (let page = 0; page < pages; page += 1) {
    document.insertPage(-1, document.addPage([0, 0, 300, 300], 0, resources, "q 200 0 0 200 50 50 cm /Photo Do Q"));
  }
  const saved = document.saveToBuffer({ compress: "yes" }).asUint8Array().slice();
  document.destroy();
  return saved;
}

function scanPdf() {
  const document = new mupdf.PDFDocument();
  const width = 620;
  const height = 877;
  const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, width, height], false);
  const pixels = pixmap.getPixels();
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 3;
      const ink = Math.floor(y / 14) % 2 === 0 && x % 97 < 80 ? 40 : 235;
      const value = Math.max(0, Math.min(255, ink + ((x * 7919 + y * 104729) % 31) - 15));
      pixels[at] = value;
      pixels[at + 1] = value;
      pixels[at + 2] = value;
    }
  }
  const jpeg = pixmap.asJPEG(92).slice();
  pixmap.destroy();
  const image = document.addImage(new mupdf.Image(jpeg));
  const resources = document.addObject({ XObject: { Photo: image } });
  document.insertPage(-1, document.addPage([0, 0, 297.6, 421], 0, resources, "q 297.6 0 0 421 0 0 cm /Photo Do Q"));
  const saved = document.saveToBuffer({ compress: "yes" }).asUint8Array().slice();
  document.destroy();
  return saved;
}

function firstImage(data: Uint8Array) {
  const document = mupdf.Document.openDocument(data, "application/pdf").asPDF();
  if (!document) throw new Error("not a PDF");
  const photo = document.findPage(0).get("Resources", "XObject", "Photo");
  return {
    width: photo.get("Width").asNumber(),
    filter: photo.get("Filter").asName(),
    gray: photo.get("ColorSpace").isName() && photo.get("ColorSpace").asName() === "DeviceGray",
    pages: document.countPages(),
  };
}

function centerColor(data: Uint8Array) {
  const document = mupdf.Document.openDocument(data, "application/pdf");
  const pixmap = document.loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false);
  const at = 150 * pixmap.getStride() + 150 * 3;
  return [...pixmap.getPixels().slice(at, at + 3)];
}

describe("resampledSize", () => {
  it("leaves images near the target resolution alone", () => {
    expect(resampledSize({ width: 300, height: 300 }, { width: 144, height: 144 }, 150)).toBeNull();
    expect(resampledSize({ width: 400, height: 400 }, { width: 144, height: 144 }, 150)).toBeNull();
    expect(resampledSize({ width: 100, height: 100 }, { width: 0, height: 50 }, 150)).toBeNull();
  });

  it("scales oversized images to the target resolution, keeping the shape", () => {
    expect(resampledSize({ width: 3000, height: 2000 }, { width: 360, height: 240 }, 150)).toEqual({ width: 750, height: 500 });
    expect(resampledSize({ width: 4000, height: 1000 }, { width: 144, height: 72 }, 100)).toEqual({ width: 400, height: 100 });
  });
});

describe("compressPdf", () => {
  it("shrinks oversized photos to the level's resolution as JPEG", async () => {
    const original = photoPdf({ pages: 2 });
    const progress: number[] = [];
    const compressed = await compressPdf(original, "recommended", (value) => progress.push(value));
    expect(compressed).not.toBeNull();
    if (!compressed) return;
    expect(compressed.length).toBeLessThan(original.length / 4);
    const image = firstImage(compressed);
    expect(image).toMatchObject({ width: 417, filter: "DCTDecode", gray: false, pages: 2 });
    const [red, green, blue] = centerColor(compressed);
    const [red0, green0, blue0] = centerColor(original);
    expect(Math.abs(red - red0) + Math.abs(green - green0) + Math.abs(blue - blue0)).toBeLessThan(30);
    expect(progress.at(-1)).toBe(1);
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
    const strong = await compressPdf(original, "strong");
    expect(strong && firstImage(strong).width).toBe(278);
  });

  it("shrinks a scan saved at 150 dpi only at the maximum level", async () => {
    const original = scanPdf();
    expect(firstImage(original).filter).toBe("DCTDecode");
    const recommended = await compressPdf(original, "recommended");
    expect(firstImage(recommended ?? original).width).toBe(620);
    const strong = await compressPdf(original, "strong");
    expect(strong).not.toBeNull();
    if (!strong) return;
    expect(strong.length).toBeLessThan(original.length * 0.7);
    expect(firstImage(strong).width).toBe(413);
  });

  it("stores gray pictures with one channel", async () => {
    const compressed = await compressPdf(photoPdf({ gray: true }), "recommended");
    expect(compressed && firstImage(compressed).gray).toBe(true);
  });

  it("gives nothing back when the file cannot get smaller", async () => {
    const once = await compressPdf(photoPdf(), "strong");
    expect(once).not.toBeNull();
    if (once) expect(await compressPdf(once, "strong")).toBeNull();
  });

  it("asks for the password of a locked file", async () => {
    const locked = await protectPdf(photoPdf(), "clave");
    await expect(compressPdf(locked, "recommended")).rejects.toMatchObject({ fault: "password" });
  });
});
