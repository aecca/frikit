import { decodePDFRawStream, PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { describe, expect, it } from "vitest";
import type { Crop } from "~/lib/crop";
import type { Box } from "~/lib/geometry";
import {
  a4,
  a4Grid,
  a4Margin,
  backdropFill,
  backdrops,
  convertLength,
  customSize,
  guideArea,
  isBlurry,
  letter,
  outputName,
  photoPixels,
  photoSheet,
  photoSheetGrid,
  pixels,
  points,
  presetIds,
  presets,
  presetSize,
  readLength,
  sourceRegion,
  withJpegDpi,
} from "./logic";
import { sheetPdfBytes } from "./pdf";

function crop(x: number, y: number, width: number, height: number, rotation: Crop["rotation"] = 0): Crop {
  return { x, y, width, height, rotation, flipX: false, flipY: false };
}

function inside(box: Box, area: Box) {
  return (
    box.x >= area.x - 1e-6 &&
    box.y >= area.y - 1e-6 &&
    box.x + box.width <= area.x + area.width + 1e-6 &&
    box.y + box.height <= area.y + area.height + 1e-6
  );
}

function overlaps(a: Box, b: Box) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

function tinyJpeg(width: number, height: number) {
  return new Uint8Array([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03, 0x01, 0x22,
    0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xd9,
  ]);
}

describe("presets", () => {
  it("keeps each size in millimeters", () => {
    expect(presetSize("30x40")).toEqual({ width: 30, height: 40 });
    expect(presetSize("25x30")).toEqual({ width: 25, height: 30 });
    expect(presetSize("35x45")).toEqual({ width: 35, height: 45 });
    expect(presetSize("40x40")).toEqual({ width: 40, height: 40 });
    expect(presetSize("2x2in")).toEqual({ width: 50.8, height: 50.8 });
  });

  it("places the US head between 50% and 69% of the height, around the eye line", () => {
    const guide = presets["2x2in"].guide;
    expect(guide?.top).toBeCloseTo(0.0775, 6);
    expect(guide?.bottom).toBeCloseTo(0.6725, 6);
    const height = (guide?.bottom ?? 0) - (guide?.top ?? 0);
    expect(height).toBeGreaterThanOrEqual(0.5);
    expect(height).toBeLessThanOrEqual(0.69);
  });

  it("makes the Schengen face 34 mm tall, inside the 32 to 36 mm rule, centered", () => {
    const guide = presets["35x45"].guide;
    expect(((guide?.bottom ?? 0) - (guide?.top ?? 0)) * 45).toBeCloseTo(34, 6);
    expect(guide?.top).toBeCloseTo(5.5 / 45, 6);
  });

  it("only draws a guide where the rule gives the head size", () => {
    expect(presetIds.filter((id) => presets[id].guide)).toEqual(["35x45", "2x2in"]);
  });

  it("turns a guide into an oval area of the photo", () => {
    const us = guideArea({ top: 0.0775, bottom: 0.6725 }, presetSize("2x2in"));
    expect(us.x).toBeCloseTo(0.29175, 6);
    expect(us.y).toBeCloseTo(0.0775, 6);
    expect(us.width).toBeCloseTo(0.4165, 6);
    expect(us.height).toBeCloseTo(0.595, 6);
    const schengen = guideArea({ top: 5.5 / 45, bottom: 39.5 / 45 }, presetSize("35x45"));
    expect(schengen.x).toBeCloseTo(0.16, 6);
    expect(schengen.width).toBeCloseTo(0.68, 6);
  });
});

describe("pixels and points", () => {
  it("measures each photo at 300 dpi", () => {
    expect(photoPixels(presetSize("30x40"))).toEqual({ width: 354, height: 472 });
    expect(photoPixels(presetSize("25x30"))).toEqual({ width: 295, height: 354 });
    expect(photoPixels(presetSize("35x45"))).toEqual({ width: 413, height: 531 });
    expect(photoPixels(presetSize("40x40"))).toEqual({ width: 472, height: 472 });
    expect(photoPixels(presetSize("2x2in"))).toEqual({ width: 600, height: 600 });
  });

  it("makes the 10 × 15 cm sheet a 4 × 6 inch print", () => {
    expect(pixels(photoSheet.width)).toBe(1200);
    expect(pixels(photoSheet.height)).toBe(1800);
  });

  it("measures A4 in PDF points", () => {
    expect(points(a4.width)).toBeCloseTo(595.28, 2);
    expect(points(a4.height)).toBeCloseTo(841.89, 2);
  });
});

describe("10 × 15 cm sheet", () => {
  it("fits as many copies as it can, turning the sheet when more fit", () => {
    const counts = presetIds.map((id) => {
      const grid = photoSheetGrid(presetSize(id));
      return [id, grid.count, grid.landscape];
    });
    expect(counts).toEqual([
      ["30x40", 9, false],
      ["25x30", 15, true],
      ["35x45", 8, true],
      ["40x40", 6, false],
      ["2x2in", 2, false],
    ]);
  });

  it("centers 3 × 4 cm photos between cut lines", () => {
    const grid = photoSheetGrid(presetSize("30x40"));
    expect(grid.sheet).toEqual({ width: 1200, height: 1800 });
    expect(grid.photos[0]).toEqual({ x: 67, y: 190, width: 354, height: 472 });
    expect(grid.photos[8]).toEqual({ x: 779, y: 1138, width: 354, height: 472 });
    expect(grid.lines.map((line) => line.x).slice(0, 4)).toEqual([65, 421, 777, 1133]);
    expect(grid.lines.map((line) => line.y).slice(4)).toEqual([188, 662, 1136, 1610]);
  });

  it("keeps photos apart from the lines and inside the margins", () => {
    for (const id of presetIds) {
      const grid = photoSheetGrid(presetSize(id));
      const margin = pixels(photoSheet.margin);
      const area = {
        x: margin,
        y: margin,
        width: grid.sheet.width - 2 * margin,
        height: grid.sheet.height - 2 * margin,
      };
      for (const photo of grid.photos) {
        expect(inside(photo, area)).toBe(true);
        expect(Number.isInteger(photo.x) && Number.isInteger(photo.y)).toBe(true);
        for (const line of grid.lines) expect(overlaps(photo, line)).toBe(false);
      }
      for (const line of grid.lines) expect(inside(line, area)).toBe(true);
    }
  });

  it("says when a photo does not fit", () => {
    const grid = photoSheetGrid({ width: 120, height: 160 });
    expect(grid.count).toBe(0);
    expect(grid.photos).toEqual([]);
    expect(grid.lines).toEqual([]);
  });
});

describe("A4 sheet", () => {
  it("fits as many copies as it can", () => {
    const counts = presetIds.map((id) => [id, a4Grid(presetSize(id)).count, a4Grid(presetSize(id)).landscape]);
    expect(counts).toEqual([
      ["30x40", 36, false],
      ["25x30", 60, true],
      ["35x45", 28, true],
      ["40x40", 24, false],
      ["2x2in", 15, false],
    ]);
  });

  it("keeps every photo where both A4 and letter paper can print it", () => {
    for (const id of presetIds) {
      const grid = a4Grid(presetSize(id));
      const width = points(Math.min(a4.width, letter.width) - 2 * a4Margin);
      const height = points(Math.min(a4.height, letter.height) - 2 * a4Margin);
      const area = grid.landscape
        ? { x: (grid.sheet.width - height) / 2, y: (grid.sheet.height - width) / 2, width: height, height: width }
        : { x: (grid.sheet.width - width) / 2, y: (grid.sheet.height - height) / 2, width, height };
      for (const photo of grid.photos) {
        expect(inside(photo, area)).toBe(true);
        expect(photo.width).toBeCloseTo(points(presetSize(id).width), 6);
      }
    }
  });

  it("draws one photo per spot and the cut lines in the PDF", async () => {
    const size = presetSize("35x45");
    const grid = a4Grid(size);
    const document = await PDFDocument.load(await sheetPdfBytes(tinyJpeg(413, 531), size));
    expect(document.getPageCount()).toBe(1);
    const page = document.getPage(0);
    expect(page.getWidth()).toBeCloseTo(841.89, 2);
    expect(page.getHeight()).toBeCloseTo(595.28, 2);
    const images = page.node.Resources()?.lookup(PDFName.of("XObject"), PDFDict);
    expect(new Set(images?.values().map(String)).size).toBe(1);
    const contents = page.node.Contents();
    const streams = contents instanceof PDFArray ? contents.asArray().map((ref) => document.context.lookup(ref)) : [contents];
    const text = streams
      .map((stream) => new TextDecoder().decode(decodePDFRawStream(stream as PDFRawStream).decode()))
      .join("\n");
    expect(text.match(/\bDo\b/g)?.length).toBe(28);
    expect(text.match(/\bf\b/g)?.length).toBe(grid.lines.length);
    expect(text).toContain("0.7 g");
    expect(grid.lines.length).toBe(8 + 5);
  });
});

describe("custom size", () => {
  it("reads the decimal mark of each country", () => {
    expect(readLength("3,5", "cm", "es-AR")).toBe(35);
    expect(readLength("3.5", "cm", "es-MX")).toBe(35);
    expect(readLength("4,5", "cm", "pt-BR")).toBe(45);
    expect(readLength("35", "mm", "es-419")).toBe(35);
    expect(readLength("50,8", "mm", "es-CO")).toBe(50.8);
  });

  it("rejects sizes that are empty, not numbers or out of range", () => {
    expect(readLength("", "cm", "es-AR")).toBeNull();
    expect(readLength("tres", "cm", "es-AR")).toBeNull();
    expect(readLength("0,5", "cm", "es-AR")).toBeNull();
    expect(readLength("25", "cm", "es-AR")).toBeNull();
    expect(readLength("9", "mm", "es-AR")).toBeNull();
    expect(readLength("1", "cm", "es-AR")).toBe(10);
    expect(readLength("200", "mm", "es-AR")).toBe(200);
  });

  it("needs both sides", () => {
    expect(customSize("3,5", "4,5", "cm", "pt-BR")).toEqual({ width: 35, height: 45 });
    expect(customSize("3,5", "", "cm", "pt-BR")).toBeNull();
  });

  it("changes the unit without changing the size", () => {
    expect(convertLength("3,5", "cm", "mm", "es-AR")).toBe(35);
    expect(convertLength("35", "mm", "cm", "es-AR")).toBe(3.5);
    expect(convertLength("50.8", "mm", "cm", "en-US")).toBe(5.08);
    expect(convertLength("x", "mm", "cm", "en-US")).toBeNull();
  });
});

describe("crop", () => {
  it("maps the crop on the preview to the original photo at the exact ratio", () => {
    const region = sourceRegion(
      crop(100, 50, 300, 400),
      { width: 1024, height: 768 },
      { width: 4032, height: 3024 },
      0.75,
    );
    expect(region).toEqual({ x: 393.75, y: 196.875, width: 1181.25, height: 1575 });
  });

  it("swaps sides when the photo is turned", () => {
    const region = sourceRegion(
      crop(100, 50, 300, 400, 90),
      { width: 768, height: 1024 },
      { width: 3024, height: 4032 },
      0.75,
    );
    expect(region).toEqual({ x: 393.75, y: 196.875, width: 1181.25, height: 1575 });
  });

  it("keeps the area inside the photo", () => {
    const edge = sourceRegion(crop(900, 0, 100, 200), { width: 1000, height: 1000 }, { width: 2000, height: 2000 }, 0.75);
    expect(edge.x).toBe(1750);
    expect(edge.width).toBe(250);
    expect(edge.height).toBeCloseTo(333.333, 3);
    const whole = sourceRegion(crop(0, 0, 1000, 1000), { width: 1000, height: 1000 }, { width: 2000, height: 2000 }, 0.75);
    expect(whole).toEqual({ x: 250, y: 0, width: 1500, height: 2000 });
  });

  it("warns when the crop has fewer than 200 pixels per inch", () => {
    const photo = presetSize("35x45");
    expect(isBlurry({ width: 1181.25, height: 1575 }, photo)).toBe(false);
    expect(isBlurry({ width: 276, height: 355 }, photo)).toBe(false);
    expect(isBlurry({ width: 275, height: 354 }, photo)).toBe(true);
  });

});

describe("files", () => {
  it("adds a 300 dpi JFIF header to a JPEG without one", () => {
    const jpeg = tinyJpeg(10, 10);
    const result = withJpegDpi(jpeg);
    expect(result.length).toBe(jpeg.length + 18);
    expect([...result.subarray(0, 20)]).toEqual([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x02, 0x01, 0x01, 0x2c, 0x01, 0x2c, 0x00,
      0x00,
    ]);
    expect([...result.subarray(20)]).toEqual([...jpeg.subarray(2)]);
  });

  it("sets 300 dpi on a JPEG that has a JFIF header", () => {
    const jpeg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00,
      0x00, 0xff, 0xd9,
    ]);
    const result = withJpegDpi(jpeg);
    expect(result.length).toBe(jpeg.length);
    expect([...result.subarray(13, 18)]).toEqual([0x01, 0x01, 0x2c, 0x01, 0x2c]);
    expect(jpeg[13]).toBe(0);
  });

  it("leaves other files alone", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(withJpegDpi(png)).toBe(png);
  });

  it("names files by size and sheet in each language", () => {
    expect(outputName("single", presetSize("35x45"), { one: "foto", many: "fotos" })).toBe("foto-35x45mm.jpg");
    expect(outputName("sheet", presetSize("30x40"), { one: "foto", many: "fotos" })).toBe("fotos-30x40mm-10x15.jpg");
    expect(outputName("a4", presetSize("2x2in"), { one: "photo", many: "photos" })).toBe("photos-51x51mm-a4.pdf");
  });
});

describe("background", () => {
  it("keeps the photo's own background unless a color is chosen", () => {
    expect(backdropFill("original")).toBeNull();
  });

  it("only offers plain, light colors", () => {
    for (const backdrop of backdrops.filter((each) => each !== "original")) {
      const fill = backdropFill(backdrop) ?? "";
      expect(fill).toMatch(/^#[0-9a-f]{6}$/);
      const [red, green, blue] = [1, 3, 5].map((at) => parseInt(fill.slice(at, at + 2), 16));
      expect(0.2126 * red + 0.7152 * green + 0.0722 * blue).toBeGreaterThan(215);
    }
  });
});
