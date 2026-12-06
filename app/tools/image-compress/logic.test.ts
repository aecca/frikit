import { describe, expect, it } from "vitest";
import { compressedName, outputFormat, savedPercent } from "./logic";

const file = (name: string, type: string) => ({ name, type });

describe("outputFormat", () => {
  it("keeps the format when it can be written", () => {
    expect(outputFormat("original", file("captura.png", "image/png"))).toBe("png");
    expect(outputFormat("original", file("foto.webp", "image/webp"))).toBe("webp");
    expect(outputFormat("original", file("foto.avif", "image/avif"))).toBe("avif");
    expect(outputFormat("original", file("IMG_1234.JPG", ""))).toBe("jpeg");
  });

  it("turns formats that cannot be written into JPG", () => {
    expect(outputFormat("original", file("animacion.gif", "image/gif"))).toBe("jpeg");
    expect(outputFormat("original", file("dibujo.bmp", "image/bmp"))).toBe("jpeg");
    expect(outputFormat("original", file("IMG_0001.HEIC", "image/heic"))).toBe("jpeg");
  });

  it("follows the chosen format", () => {
    expect(outputFormat("webp", file("captura.png", "image/png"))).toBe("webp");
    expect(outputFormat("jpeg", file("foto.webp", "image/webp"))).toBe("jpeg");
  });
});

describe("savedPercent", () => {
  it("rounds what was saved", () => {
    expect(savedPercent(1000, 270)).toBe(73);
    expect(savedPercent(1000, 1200)).toBe(-20);
    expect(savedPercent(0, 10)).toBe(0);
  });
});

describe("compressedName", () => {
  it("adds a suffix and keeps the extension when the format stays", () => {
    expect(compressedName("IMG_1234.JPG", "jpeg", "comprimido")).toBe("IMG_1234-comprimido.JPG");
    expect(compressedName("captura.png", "png", "comprimido")).toBe("captura-comprimido.png");
    expect(compressedName("foto.final.jpeg", "jpeg", "compressed")).toBe("foto.final-compressed.jpeg");
  });

  it("uses the extension of the new format when it changes", () => {
    expect(compressedName("captura.png", "webp", "comprimido")).toBe("captura-comprimido.webp");
    expect(compressedName("IMG_0001.HEIC", "jpeg", "compressed")).toBe("IMG_0001-compressed.jpg");
    expect(compressedName("sin-extension", "jpeg", "comprimido")).toBe("sin-extension-comprimido.jpg");
  });
});
