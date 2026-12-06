import { describe, expect, it } from "vitest";
import { describeContent, sniff } from "./logic";

const bytesOf = (...values: number[]) => new Uint8Array(values);

describe("sniff", () => {
  it("recognizes common files from their first bytes", () => {
    const cases: [number[], string][] = [
      [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a], "png"],
      [[0xff, 0xd8, 0xff, 0xe0], "jpg"],
      [[0x47, 0x49, 0x46, 0x38, 0x39, 0x61], "gif"],
      [[0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50], "webp"],
      [[0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45], "wav"],
      [[0x25, 0x50, 0x44, 0x46, 0x2d, 0x31], "pdf"],
      [[0x50, 0x4b, 0x03, 0x04], "zip"],
      [[0x1f, 0x8b, 0x08], "gz"],
      [[0x49, 0x44, 0x33, 0x04], "mp3"],
      [[0xff, 0xfb, 0x90, 0x00], "mp3"],
      [[0x77, 0x4f, 0x46, 0x32], "woff2"],
      [[0x1a, 0x45, 0xdf, 0xa3], "webm"],
    ];
    for (const [bytes, extension] of cases) expect(sniff(new Uint8Array(bytes))?.extension).toBe(extension);
  });

  it("reads the brand of MP4-like files", () => {
    const box = (brand: string) => new Uint8Array([0, 0, 0, 0x18, ...new TextEncoder().encode(`ftyp${brand}`), 0, 0]);
    expect(sniff(box("avif"))).toEqual({ mime: "image/avif", extension: "avif" });
    expect(sniff(box("heic"))?.extension).toBe("heic");
    expect(sniff(box("M4A "))?.extension).toBe("m4a");
    expect(sniff(box("isom"))).toEqual({ mime: "video/mp4", extension: "mp4" });
  });

  it("checks the size of BMP files", () => {
    const bmp = new Uint8Array(20);
    bmp.set([0x42, 0x4d, 20, 0, 0, 0]);
    expect(sniff(bmp)?.extension).toBe("bmp");
    expect(sniff(new TextEncoder().encode("BMW is a car brand"))).toBeNull();
  });
});

describe("describeContent", () => {
  it("names files by their bytes first", () => {
    expect(describeContent(bytesOf(0x25, 0x50, 0x44, 0x46, 0x2d), "text/plain")).toEqual({
      mime: "application/pdf",
      extension: "pdf",
      text: null,
    });
  });

  it("finds text, SVG and other bytes", () => {
    expect(describeContent(new TextEncoder().encode("hola"))).toEqual({ mime: "text/plain", extension: "txt", text: "hola" });
    expect(describeContent(new TextEncoder().encode('<?xml version="1.0"?>\n<svg xmlns="x"></svg>'))).toMatchObject({
      mime: "image/svg+xml",
      extension: "svg",
    });
    expect(describeContent(bytesOf(0x86, 0x89, 0x5a))).toEqual({ mime: "application/octet-stream", extension: "bin", text: null });
  });

  it("follows the type a data URL declares", () => {
    expect(describeContent(new TextEncoder().encode('{"a":1}'), "application/json")).toEqual({
      mime: "application/json",
      extension: "json",
      text: '{"a":1}',
    });
    expect(describeContent(new TextEncoder().encode("a,b"), "text/csv")).toMatchObject({ extension: "csv", text: "a,b" });
    expect(describeContent(new TextEncoder().encode("x"), "application/x-thing")).toEqual({
      mime: "application/x-thing",
      extension: "txt",
      text: null,
    });
  });
});
