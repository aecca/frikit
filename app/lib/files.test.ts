import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { baseName, extensionOf, formatBytes, moveItem, outputName, uniqueNames, withExtension, zipFiles } from "./files";

describe("formatBytes", () => {
  it("uses the largest unit that keeps the number readable", () => {
    expect(formatBytes(512, "en")).toBe("512\u00a0B");
    expect(formatBytes(1536, "en")).toBe("1.5\u00a0KB");
    expect(formatBytes(1536, "es")).toBe("1,5\u00a0KB");
    expect(formatBytes(250 * 1024 * 1024, "en")).toBe("250\u00a0MB");
  });
});

describe("file names", () => {
  it("splits names and extensions", () => {
    expect(baseName("factura.final.pdf")).toBe("factura.final");
    expect(baseName(".env")).toBe(".env");
    expect(extensionOf("Foto.JPG")).toBe("jpg");
    expect(withExtension("foto.png", "webp")).toBe("foto.webp");
  });

  it("adds the suffix to an output name only when the extension stays the same", () => {
    expect(outputName("viaje.mp4", "mp4", "-comprimido")).toBe("viaje-comprimido.mp4");
    expect(outputName("Clip.MP4", "mp4", "-compressed")).toBe("Clip-compressed.mp4");
    expect(outputName("IMG_1234.MOV", "mp4", "-comprimido")).toBe("IMG_1234.mp4");
    expect(outputName("sin extension", "mp4", "-comprimido")).toBe("sin extension.mp4");
    expect(outputName("canción.mp3", "m4r", "-recortado")).toBe("canción.m4r");
  });

  it("numbers repeated names", () => {
    expect(uniqueNames(["a.jpg", "a.jpg", "A.JPG", "a (2).jpg", "b"])).toEqual([
      "a.jpg",
      "a (2).jpg",
      "A (3).jpg",
      "a (2) (2).jpg",
      "b",
    ]);
  });
});

describe("zipFiles", () => {
  it("stores every file under a unique name", async () => {
    const zip = zipFiles([
      { name: "a.txt", data: new TextEncoder().encode("uno") },
      { name: "a.txt", data: new TextEncoder().encode("dos") },
    ]);
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(Object.keys(files)).toEqual(["a.txt", "a (2).txt"]);
    expect(new TextDecoder().decode(files["a (2).txt"])).toBe("dos");
  });
});

describe("moveItem", () => {
  it("moves an item and leaves the original alone", () => {
    const items = ["a", "b", "c"];
    expect(moveItem(items, 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(items, 2, 1)).toEqual(["a", "c", "b"]);
    expect(moveItem(items, 0, 5)).toEqual(items);
    expect(items).toEqual(["a", "b", "c"]);
  });
});
