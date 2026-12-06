import { describe, expect, it } from "vitest";
import { encodingOfType, formatLabel, isHeif, sourceEncoding } from "./types";

const file = (name: string, type = "") => ({ name, type });

describe("sourceEncoding", () => {
  it("reads the format from the type", () => {
    expect(sourceEncoding({ name: "foto.jpg", type: "image/jpeg" })).toBe("jpeg");
    expect(sourceEncoding({ name: "foto", type: "image/avif" })).toBe("avif");
    expect(sourceEncoding({ name: "animacion.png", type: "image/gif" })).toBeUndefined();
  });

  it("falls back to the extension when there is no type", () => {
    expect(sourceEncoding({ name: "IMG_1234.JPG", type: "" })).toBe("jpeg");
    expect(sourceEncoding({ name: "captura.png", type: "" })).toBe("png");
    expect(sourceEncoding({ name: "IMG_1234.HEIC", type: "" })).toBeUndefined();
  });
});

describe("encodingOfType", () => {
  it("knows every format the encoders write", () => {
    expect(["image/jpeg", "image/png", "image/webp", "image/avif"].map(encodingOfType)).toEqual(["jpeg", "png", "webp", "avif"]);
    expect(encodingOfType("image/heic")).toBeUndefined();
  });
});

describe("isHeif", () => {
  it("spots iPhone photos by type or by name", () => {
    expect(isHeif({ name: "IMG_0001.HEIC", type: "" })).toBe(true);
    expect(isHeif({ name: "foto", type: "image/heif" })).toBe(true);
    expect(isHeif({ name: "foto.jpg", type: "image/jpeg" })).toBe(false);
  });
});

describe("formatLabel", () => {
  it("names the original format the way people know it", () => {
    expect(formatLabel(file("foto.jpeg", "image/jpeg"))).toBe("JPG");
    expect(formatLabel(file("captura.png", "image/png"))).toBe("PNG");
    expect(formatLabel(file("foto.webp", "image/webp"))).toBe("WebP");
    expect(formatLabel(file("animacion.gif", "image/gif"))).toBe("GIF");
    expect(formatLabel(file("logo.svg", "image/svg+xml"))).toBe("SVG");
    expect(formatLabel(file("foto.heic"))).toBe("HEIC");
    expect(formatLabel(file("IMG_0001.HEIC", "image/heic"))).toBe("HEIC");
  });
});
