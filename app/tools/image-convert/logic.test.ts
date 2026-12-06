import { describe, expect, it } from "vitest";
import { uniqueNames } from "~/lib/files";
import { convertedName, isAlready, paintsBackground, targets, white } from "./logic";

const file = (name: string, type = "") => ({ name, type });

describe("targets", () => {
  it("offers the four formats people use on the web", () => {
    expect(targets).toEqual(["jpeg", "png", "webp", "avif"]);
  });
});

describe("isAlready", () => {
  it("spots files that are already in the chosen format", () => {
    expect(isAlready(file("foto.jpeg", "image/jpeg"), "jpeg")).toBe(true);
    expect(isAlready(file("captura.png", "image/png"), "jpeg")).toBe(false);
    expect(isAlready(file("foto.webp", "image/webp"), "webp")).toBe(true);
    expect(isAlready(file("foto.avif", "image/avif"), "avif")).toBe(true);
  });

  it("trusts the type over the name, and the name only when there is no type", () => {
    expect(isAlready(file("animacion.png", "image/gif"), "png")).toBe(false);
    expect(isAlready(file("IMG_1234.JPG"), "jpeg")).toBe(true);
    expect(isAlready(file("IMG_0001.HEIC"), "jpeg")).toBe(false);
  });
});

describe("convertedName", () => {
  it("changes only the extension", () => {
    expect(convertedName("captura.PNG", "jpeg")).toBe("captura.jpg");
    expect(convertedName("foto.final.webp", "png")).toBe("foto.final.png");
    expect(convertedName("sin-extension", "webp")).toBe("sin-extension.webp");
    expect(convertedName("IMG_0001.HEIC", "avif")).toBe("IMG_0001.avif");
  });

  it("keeps names apart in the zip when two files end up with the same one", () => {
    const names = ["foto.png", "foto.webp", "Foto.gif"].map((name) => convertedName(name, "jpeg"));
    expect(uniqueNames(names)).toEqual(["foto.jpg", "foto (2).jpg", "Foto (3).jpg"]);
  });
});

describe("paintsBackground", () => {
  it("paints a chosen color behind transparent parts only when the format is JPG", () => {
    expect(paintsBackground("jpeg", "#000000")).toBe(true);
    expect(paintsBackground("jpeg", white)).toBe(false);
    expect(paintsBackground("jpeg", "#FFFFFF")).toBe(false);
    expect(paintsBackground("png", "#000000")).toBe(false);
    expect(paintsBackground("webp", "#ff0000")).toBe(false);
  });
});
