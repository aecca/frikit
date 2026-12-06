import { zlibSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { orientationSegment } from "~/lib/metadata";
import {
  imageMatrix,
  imagesToPdf,
  marginSize,
  pageLayout,
  type PageSettings,
  type PdfImage,
  prepareImage,
  readJpegInfo,
  readPngSize,
  shownSize,
  turnOrientation,
} from "./logic";

const a4: PageSettings = { size: "a4", orientation: "auto", margin: true };
const letter: PageSettings = { size: "letter", orientation: "auto", margin: false };
const photo: PageSettings = { size: "image", orientation: "auto", margin: true };

function concat(...parts: (Uint8Array | number[])[]) {
  const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return bytes;
}

function segment(marker: number, data: Uint8Array) {
  return concat([0xff, marker, (data.length + 2) >> 8, (data.length + 2) & 0xff], data);
}

function exif(orientation: number, little: boolean) {
  const bytes = new Uint8Array(44);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode("Exif"));
  view.setUint16(6, little ? 0x4949 : 0x4d4d);
  view.setUint16(8, 42, little);
  view.setUint32(10, 8, little);
  view.setUint16(14, 2, little);
  view.setUint16(16, 0x010f, little);
  view.setUint16(18, 2, little);
  view.setUint16(28, 0x0112, little);
  view.setUint16(30, 3, little);
  view.setUint32(32, 1, little);
  view.setUint16(36, orientation, little);
  return bytes;
}

function jpeg(width: number, height: number, ...segments: Uint8Array[]) {
  const frame = new Uint8Array([8, height >> 8, height & 0xff, width >> 8, width & 0xff, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  return concat([0xff, 0xd8], ...segments, segment(0xc0, frame), [0xff, 0xd9]);
}

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array) {
  const bytes = concat([0, 0, 0, 0], new TextEncoder().encode(type), data, [0, 0, 0, 0]);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, data.length);
  view.setUint32(8 + data.length, crc32(bytes.subarray(4, 8 + data.length)));
  return bytes;
}

function png(width: number, height: number) {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 2, 0, 0, 0], 8);
  const rows = new Uint8Array(height * (1 + width * 3)).fill(0x80);
  for (let row = 0; row < height; row += 1) rows[row * (1 + width * 3)] = 0;
  return concat(
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    chunk("IHDR", header),
    chunk("IDAT", zlibSync(rows)),
    chunk("IEND", new Uint8Array()),
  );
}

async function pageSizes(bytes: Uint8Array) {
  const document = await PDFDocument.load(bytes);
  return document.getPages().map((page) => [page.getWidth(), page.getHeight()].map((value) => Math.round(value * 100) / 100));
}

describe("readJpegInfo", () => {
  it("reads the size and the EXIF orientation in either byte order", () => {
    expect(readJpegInfo(jpeg(400, 300))).toEqual({ width: 400, height: 300, orientation: 1 });
    expect(readJpegInfo(jpeg(400, 300, segment(0xe1, exif(6, false))))).toEqual({ width: 400, height: 300, orientation: 6 });
    expect(readJpegInfo(jpeg(400, 300, segment(0xe1, exif(3, true))))).toEqual({ width: 400, height: 300, orientation: 3 });
  });

  it("skips other segments before the EXIF one", () => {
    const jfif = segment(0xe0, new TextEncoder().encode("JFIF\0\x01\x01\0\0\x01\0\x01\0\0"));
    const xmp = segment(0xe1, new TextEncoder().encode("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>"));
    expect(readJpegInfo(jpeg(10, 20, jfif, xmp, segment(0xe1, exif(8, false))))).toEqual({ width: 10, height: 20, orientation: 8 });
  });

  it("treats a missing or odd orientation as upright", () => {
    expect(readJpegInfo(jpeg(10, 20, segment(0xe1, exif(9, true))))?.orientation).toBe(1);
    expect(readJpegInfo(jpeg(10, 20, segment(0xe1, new TextEncoder().encode("Exif\0\0MM"))))?.orientation).toBe(1);
  });

  it("refuses bytes that are not a whole JPEG header", () => {
    expect(readJpegInfo(new TextEncoder().encode("hola"))).toBeNull();
    expect(readJpegInfo(jpeg(400, 300).slice(0, 12))).toBeNull();
    expect(readJpegInfo(png(3, 2))).toBeNull();
  });
});

describe("readPngSize", () => {
  it("reads the size from the header", () => {
    expect(readPngSize(png(3, 2))).toEqual({ width: 3, height: 2 });
    expect(readPngSize(jpeg(3, 2))).toBeNull();
  });
});

describe("prepareImage", () => {
  it("keeps the JPEG image as it is and drops what it says about the photo", async () => {
    const xmp = segment(0xe1, new TextEncoder().encode("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>Lima</x:xmpmeta>"));
    const comment = segment(0xfe, new TextEncoder().encode("Casa de la abuela"));
    const photo = jpeg(400, 300, segment(0xe1, exif(6, false)), xmp, comment);
    const prepared = await prepareImage(new File([photo], "foto.jpg", { type: "image/jpeg" }));
    const cleaned = jpeg(400, 300, orientationSegment(6));
    expect(prepared).toEqual({ kind: "jpeg", bytes: cleaned, width: 400, height: 300, orientation: 6 });
    expect(shownSize(prepared)).toEqual({ width: 300, height: 400 });
  });

  it("keeps PNG bytes as they are", async () => {
    const capture = png(3, 2);
    const prepared = await prepareImage(new File([capture], "captura.png"));
    expect(prepared).toEqual({ kind: "png", bytes: capture, width: 3, height: 2, orientation: 1 });
  });
});

describe("pageLayout", () => {
  it("centers a portrait photo on an A4 page with a 1 cm margin", () => {
    const { page, image } = pageLayout({ width: 300, height: 400 }, a4);
    expect(page).toEqual({ width: 595.28, height: 841.89 });
    expect(marginSize).toBeCloseTo(28.35, 2);
    expect(image.x).toBeCloseTo(marginSize, 6);
    expect(image.width).toBeCloseTo(595.28 - 2 * marginSize, 6);
    expect(image.width / image.height).toBeCloseTo(0.75, 6);
    expect(image.y + image.height / 2).toBeCloseTo(841.89 / 2, 6);
  });

  it("turns the page for a landscape photo and fills it without a margin", () => {
    const { page, image } = pageLayout({ width: 4000, height: 3000 }, letter);
    expect(page).toEqual({ width: 792, height: 612 });
    expect(image).toEqual({ x: 0, y: 9, width: 792, height: 594 });
    expect(pageLayout({ width: 500, height: 500 }, letter).page).toEqual({ width: 612, height: 792 });
  });

  it("keeps the chosen orientation whatever the photo's shape", () => {
    expect(pageLayout({ width: 300, height: 400 }, { ...a4, orientation: "landscape" }).page).toEqual({ width: 841.89, height: 595.28 });
    const { page, image } = pageLayout({ width: 4000, height: 3000 }, { ...letter, orientation: "portrait" });
    expect(page).toEqual({ width: 612, height: 792 });
    expect(image).toEqual({ x: 0, y: 166.5, width: 612, height: 459 });
  });

  it("enlarges a small photo to fit the page", () => {
    const { image } = pageLayout({ width: 100, height: 50 }, { ...a4, margin: false });
    expect(image.width).toBeCloseTo(841.89, 6);
    expect(image.height).toBeCloseTo(420.945, 6);
  });

  it("makes the page the size of the photo, within the largest page a PDF allows", () => {
    expect(pageLayout({ width: 4032, height: 3024 }, photo)).toEqual({
      page: { width: 4032, height: 3024 },
      image: { x: 0, y: 0, width: 4032, height: 3024 },
    });
    expect(pageLayout({ width: 30000, height: 10000 }, { ...photo, orientation: "portrait" }).page).toEqual({ width: 14400, height: 4800 });
  });
});

describe("turnOrientation", () => {
  const clockwise = new Map([
    ["top left", "top right"],
    ["top right", "bottom right"],
    ["bottom right", "bottom left"],
    ["bottom left", "top left"],
  ]);

  function shownCorners(orientation: number) {
    const { width, height } = shownSize({ width: 300, height: 400, orientation });
    const [a, b, c, d, e, f] = imageMatrix(orientation, { x: 0, y: 0, width, height });
    return [0, 1].map((u) => `${b * u + d + f > 0 ? "top" : "bottom"} ${a * u + c + e > 0 ? "right" : "left"}`);
  }

  it("moves the stored top corners a quarter turn clockwise, mirrored photos too", () => {
    for (let orientation = 1; orientation <= 8; orientation += 1) {
      const turned = shownCorners(turnOrientation(orientation, 1));
      expect(turned).toEqual(shownCorners(orientation).map((corner) => clockwise.get(corner)));
    }
  });

  it("comes back after four turns and swaps the sides after one", () => {
    for (let orientation = 1; orientation <= 8; orientation += 1) {
      expect(turnOrientation(orientation, 0)).toBe(orientation);
      expect(turnOrientation(orientation, 4)).toBe(orientation);
    }
    expect(turnOrientation(1, 2)).toBe(3);
    expect(turnOrientation(1, 3)).toBe(8);
    expect(shownSize({ width: 400, height: 300, orientation: turnOrientation(1, 1) })).toEqual({ width: 300, height: 400 });
  });
});

describe("imageMatrix", () => {
  const rect = { x: 10, y: 20, width: 300, height: 400 };
  const corners = { topLeft: [10, 420], topRight: [310, 420], bottomLeft: [10, 20], bottomRight: [310, 20] };

  function map(matrix: number[], u: number, v: number) {
    const [a, b, c, d, e, f] = matrix;
    return [a * u + c * v + e, b * u + d * v + f];
  }

  it("lands the stored top corners where each EXIF orientation shows them", () => {
    const expected: Record<number, number[][]> = {
      1: [corners.topLeft, corners.topRight],
      2: [corners.topRight, corners.topLeft],
      3: [corners.bottomRight, corners.bottomLeft],
      4: [corners.bottomLeft, corners.bottomRight],
      5: [corners.topLeft, corners.bottomLeft],
      6: [corners.topRight, corners.bottomRight],
      7: [corners.bottomRight, corners.topRight],
      8: [corners.bottomLeft, corners.topLeft],
    };
    for (const [orientation, [topLeft, topRight]] of Object.entries(expected)) {
      const matrix = imageMatrix(Number(orientation), rect);
      expect(map(matrix, 0, 1)).toEqual(topLeft);
      expect(map(matrix, 1, 1)).toEqual(topRight);
      const area = [map(matrix, 0, 0), map(matrix, 1, 0), map(matrix, 0, 1), map(matrix, 1, 1)];
      expect(area.map(([x, y]) => `${x},${y}`).sort()).toEqual(["10,20", "10,420", "310,20", "310,420"]);
    }
  });
});

describe("imagesToPdf", () => {
  const images: PdfImage[] = [
    { kind: "jpeg", bytes: jpeg(400, 300), width: 400, height: 300, orientation: 1 },
    { kind: "jpeg", bytes: jpeg(300, 400), width: 300, height: 400, orientation: 1 },
    { kind: "jpeg", bytes: jpeg(400, 300, segment(0xe1, exif(6, false))), width: 400, height: 300, orientation: 6 },
    { kind: "png", bytes: png(3, 2), width: 3, height: 2, orientation: 1 },
  ];

  it("makes one page per image, landscape when the image is", async () => {
    const result = await imagesToPdf(images, a4);
    expect(result.pages).toBe(4);
    expect(result.skipped).toEqual([]);
    expect(await pageSizes(result.bytes)).toEqual([
      [841.89, 595.28],
      [595.28, 841.89],
      [595.28, 841.89],
      [841.89, 595.28],
    ]);
  });

  it("sizes each page like its image, turned by its orientation", async () => {
    const result = await imagesToPdf(images, photo);
    expect(await pageSizes(result.bytes)).toEqual([
      [400, 300],
      [300, 400],
      [300, 400],
      [3, 2],
    ]);
  });

  it("turns a page with its image and keeps the chosen orientation", async () => {
    const turned = images.map((image) => ({ ...image, orientation: turnOrientation(image.orientation, 1) }));
    expect(await pageSizes((await imagesToPdf(turned, photo)).bytes)).toEqual([
      [300, 400],
      [400, 300],
      [400, 300],
      [2, 3],
    ]);
    expect(await pageSizes((await imagesToPdf(images, { ...a4, orientation: "portrait" })).bytes)).toEqual([
      [595.28, 841.89],
      [595.28, 841.89],
      [595.28, 841.89],
      [595.28, 841.89],
    ]);
  });

  it("leaves out an image it cannot embed", async () => {
    const broken: PdfImage = { kind: "png", bytes: new Uint8Array([1, 2, 3]), width: 1, height: 1, orientation: 1 };
    const result = await imagesToPdf([images[0], broken, images[1]], letter);
    expect(result.pages).toBe(2);
    expect(result.skipped).toEqual([1]);
    expect(await pageSizes(result.bytes)).toEqual([
      [792, 612],
      [612, 792],
    ]);
  });
});
