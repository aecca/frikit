import { describe, expect, it } from "vitest";
import { enlarges, outputFormat, outputName, parsePixels, resizedSize, shownSizing, type Sizing, sizingTarget, targetKey } from "./logic";

const photo = { width: 4032, height: 3024 };

describe("resizedSize by percentage", () => {
  it("scales both sides and rounds to whole pixels", () => {
    expect(resizedSize(photo, { mode: "percent", percent: 50 })).toEqual({
      size: { width: 2016, height: 1512 },
      capped: false,
    });
    expect(resizedSize({ width: 1001, height: 333 }, { mode: "percent", percent: 50 }).size).toEqual({
      width: 501,
      height: 167,
    });
  });

  it("never goes below 1 px", () => {
    expect(resizedSize({ width: 3, height: 2000 }, { mode: "percent", percent: 10 }).size).toEqual({
      width: 1,
      height: 200,
    });
  });
});

describe("resizedSize by dimensions, keeping the proportion", () => {
  const fit = (width: number | null, height: number | null, source = photo) =>
    resizedSize(source, { mode: "size", width, height, keepRatio: true });

  it("works out the empty side from the one that was typed", () => {
    expect(fit(1200, null).size).toEqual({ width: 1200, height: 900 });
    expect(fit(null, 1080).size).toEqual({ width: 1440, height: 1080 });
  });

  it("fits each image inside the box when both sides are typed", () => {
    expect(fit(1000, 1000).size).toEqual({ width: 1000, height: 750 });
    expect(fit(1000, 1000, { width: 3024, height: 4032 }).size).toEqual({ width: 750, height: 1000 });
  });

  it("enlarges when the numbers ask for it", () => {
    expect(fit(1600, null, { width: 800, height: 600 })).toEqual({ size: { width: 1600, height: 1200 }, capped: false });
  });

  it("stops at 8000 px a side and says so", () => {
    expect(fit(20000, null, { width: 800, height: 600 })).toEqual({ size: { width: 8000, height: 6000 }, capped: true });
    expect(fit(10000, 10000, { width: 100, height: 50 })).toEqual({ size: { width: 8000, height: 4000 }, capped: true });
  });

  it("never goes below 1 px", () => {
    expect(fit(100, null, { width: 4000, height: 10 }).size).toEqual({ width: 100, height: 1 });
  });

  it("leaves the image as it is without any number", () => {
    expect(fit(null, null).size).toEqual(photo);
  });
});

describe("resizedSize by dimensions, stretching", () => {
  const stretch = (width: number | null, height: number | null) =>
    resizedSize(photo, { mode: "size", width, height, keepRatio: false });

  it("uses exactly the typed size", () => {
    expect(stretch(1000, 1000)).toEqual({ size: { width: 1000, height: 1000 }, capped: false });
  });

  it("caps each side on its own", () => {
    expect(stretch(9000, 50)).toEqual({ size: { width: 8000, height: 50 }, capped: true });
  });

  it("keeps the proportion when only one side is typed", () => {
    expect(stretch(1200, null).size).toEqual({ width: 1200, height: 900 });
  });
});

describe("targetKey", () => {
  it("ignores the proportion box when it makes no difference", () => {
    expect(targetKey({ mode: "size", width: 1200, height: null, keepRatio: true })).toBe(
      targetKey({ mode: "size", width: 1200, height: null, keepRatio: false }),
    );
    expect(targetKey({ mode: "size", width: 1200, height: 800, keepRatio: true })).not.toBe(
      targetKey({ mode: "size", width: 1200, height: 800, keepRatio: false }),
    );
  });
});

describe("shownSizing", () => {
  const locked = (side: "width" | "height", width: string, height: string): Sizing => ({ width, height, side, lock: true });

  it("makes the other side follow the photo's proportion while the lock is on", () => {
    expect(shownSizing(locked("width", "1200", "50"), photo, "es-419")).toEqual({ width: "1200", height: "900" });
    expect(shownSizing(locked("height", "50", "1080"), photo, "es-419")).toEqual({ width: "1440", height: "1080" });
    expect(shownSizing(locked("width", "1.200", ""), { width: 3024, height: 4032 }, "es-419")).toEqual({ width: "1.200", height: "1600" });
  });

  it("leaves the other side empty until it can work it out", () => {
    expect(shownSizing(locked("width", "", "900"), photo, "es-419")).toEqual({ width: "", height: "" });
    expect(shownSizing(locked("width", "1200", "900"), undefined, "es-419")).toEqual({ width: "1200", height: "" });
  });

  it("shows both sides as typed without the lock", () => {
    expect(shownSizing({ width: "1200", height: "50", side: "width", lock: false }, photo, "es-419")).toEqual({ width: "1200", height: "50" });
  });
});

describe("sizingTarget", () => {
  it("resizes every photo by the side that was typed last while the lock is on", () => {
    expect(sizingTarget({ width: "1200", height: "900", side: "width", lock: true }, "es-419")).toEqual({
      mode: "size",
      width: 1200,
      height: null,
      keepRatio: true,
    });
    expect(sizingTarget({ width: "1200", height: "900", side: "height", lock: true }, "es-419")).toEqual({
      mode: "size",
      width: null,
      height: 900,
      keepRatio: true,
    });
    expect(sizingTarget({ width: "", height: "900", side: "width", lock: true }, "es-419")).toBeNull();
  });

  it("uses both sides exactly without the lock", () => {
    expect(sizingTarget({ width: "1200", height: "50", side: "width", lock: false }, "es-419")).toEqual({
      mode: "size",
      width: 1200,
      height: 50,
      keepRatio: false,
    });
    expect(sizingTarget({ width: "", height: "", side: "width", lock: false }, "es-419")).toBeNull();
  });
});

describe("enlarges", () => {
  it("says when either side grows", () => {
    expect(enlarges(photo, { width: 2016, height: 1512 })).toBe(false);
    expect(enlarges(photo, { width: 4032, height: 3024 })).toBe(false);
    expect(enlarges({ width: 800, height: 600 }, { width: 1600, height: 1200 })).toBe(true);
    expect(enlarges({ width: 800, height: 600 }, { width: 700, height: 700 })).toBe(true);
  });
});

describe("parsePixels", () => {
  it("reads whole pixels, with or without thousands separators", () => {
    expect(parsePixels("1200", "es-419")).toEqual({ value: 1200, invalid: false });
    for (const text of ["1.200", "1,200", "1 200"]) {
      expect(parsePixels(text, "es-419").value).toBe(1200);
      expect(parsePixels(text, "pt-BR").value).toBe(1200);
    }
  });

  it("rounds decimals", () => {
    expect(parsePixels("800,4", "pt-BR").value).toBe(800);
    expect(parsePixels("800.6", "en-US").value).toBe(801);
  });

  it("treats an empty field as automatic and anything else below 1 as a mistake", () => {
    expect(parsePixels("  ", "es-419")).toEqual({ value: null, invalid: false });
    for (const text of ["0", "-5", "0.4", "abc"]) expect(parsePixels(text, "es-419")).toEqual({ value: null, invalid: true });
  });
});

describe("outputFormat", () => {
  const file = (name: string, type: string) => ({ name, type });

  it("keeps the format when it can be written", () => {
    expect(outputFormat(file("captura.png", "image/png"))).toBe("png");
    expect(outputFormat(file("foto.webp", "image/webp"))).toBe("webp");
    expect(outputFormat(file("foto.jpg", "image/jpeg"))).toBe("jpeg");
    expect(outputFormat(file("foto.avif", "image/avif"))).toBe("avif");
  });

  it("turns formats that cannot be written into JPG", () => {
    expect(outputFormat(file("animacion.gif", "image/gif"))).toBe("jpeg");
    expect(outputFormat(file("dibujo.bmp", "image/bmp"))).toBe("jpeg");
    expect(outputFormat(file("IMG_0001.HEIC", "image/heic"))).toBe("jpeg");
  });

  it("falls back to the extension when the file has no type", () => {
    expect(outputFormat(file("captura.PNG", ""))).toBe("png");
  });
});

describe("outputName", () => {
  const size = { width: 1200, height: 900 };

  it("adds the new size and keeps the extension when the format stays", () => {
    expect(outputName("IMG_1234.JPG", "jpeg", size)).toBe("IMG_1234-1200x900.JPG");
    expect(outputName("foto.jpeg", "jpeg", size)).toBe("foto-1200x900.jpeg");
  });

  it("changes the extension when the format changes", () => {
    expect(outputName("animacion.gif", "jpeg", size)).toBe("animacion-1200x900.jpg");
    expect(outputName("IMG_0001.HEIC", "jpeg", size)).toBe("IMG_0001-1200x900.jpg");
    expect(outputName("captura", "png", size)).toBe("captura-1200x900.png");
  });
});
