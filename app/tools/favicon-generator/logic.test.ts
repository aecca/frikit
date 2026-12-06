import { describe, expect, it } from "vitest";
import { encodeIco, fitLongest, isSquare, isSvg, linkTags, manifest, placement, svgSize } from "./logic";

describe("encodeIco", () => {
  it("writes the header, one entry per size and the PNG data after them", () => {
    const small = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 1);
    const large = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 2, 3);
    const ico = encodeIco([
      { size: 16, png: small },
      { size: 48, png: large },
    ]);
    expect([...ico]).toEqual([
      0, 0, 1, 0, 2, 0,
      16, 16, 0, 0, 1, 0, 32, 0, 5, 0, 0, 0, 38, 0, 0, 0,
      48, 48, 0, 0, 1, 0, 32, 0, 6, 0, 0, 0, 43, 0, 0, 0,
      0x89, 0x50, 0x4e, 0x47, 1,
      0x89, 0x50, 0x4e, 0x47, 2, 3,
    ]);
  });

  it("writes 256 px as 0 and long offsets in little endian", () => {
    const png = new Uint8Array(70_000).fill(7);
    const ico = encodeIco([
      { size: 32, png },
      { size: 256, png: Uint8Array.of(9) },
    ]);
    const view = new DataView(ico.buffer);
    expect(ico.length).toBe(6 + 32 + 70_001);
    expect(view.getUint32(6 + 8, true)).toBe(70_000);
    expect(view.getUint32(6 + 12, true)).toBe(38);
    expect([ico[22], ico[23]]).toEqual([0, 0]);
    expect(view.getUint32(22 + 12, true)).toBe(38 + 70_000);
    expect(ico[ico.length - 1]).toBe(9);
  });

  it("writes an empty icon file when there is nothing to hold", () => {
    expect([...encodeIco([])]).toEqual([0, 0, 1, 0, 0, 0]);
  });
});

describe("placement", () => {
  it("fills a square icon edge to edge without padding", () => {
    expect(placement({ width: 1024, height: 1024 }, 32, 0)).toEqual({ x: 0, y: 0, width: 32, height: 32 });
  });

  it("centers wide and tall images inside the square", () => {
    expect(placement({ width: 400, height: 200 }, 48, 0)).toEqual({ x: 0, y: 12, width: 48, height: 24 });
    expect(placement({ width: 100, height: 300 }, 16, 0)).toEqual({ x: 5, y: 0, width: 5, height: 16 });
  });

  it("leaves the padding on every side", () => {
    expect(placement({ width: 512, height: 512 }, 180, 0.1)).toEqual({ x: 18, y: 18, width: 144, height: 144 });
    expect(placement({ width: 1000, height: 500 }, 180, 0.25)).toEqual({ x: 45, y: 67, width: 90, height: 45 });
  });

  it("never draws less than one pixel", () => {
    expect(placement({ width: 5000, height: 10 }, 16, 0)).toEqual({ x: 0, y: 7, width: 16, height: 1 });
  });
});

describe("fitLongest", () => {
  it("scales the longest side to the target, up or down", () => {
    expect(fitLongest({ width: 4000, height: 3000 }, 1024)).toEqual({ width: 1024, height: 768 });
    expect(fitLongest({ width: 24, height: 48 }, 1024)).toEqual({ width: 512, height: 1024 });
    expect(fitLongest({ width: 1, height: 1 }, 1024)).toEqual({ width: 1024, height: 1024 });
  });
});

describe("svg", () => {
  it("recognizes SVG files by type or name", () => {
    expect(isSvg({ name: "logo.svg", type: "" })).toBe(true);
    expect(isSvg({ name: "logo", type: "image/svg+xml" })).toBe(true);
    expect(isSvg({ name: "logo.png", type: "image/png" })).toBe(false);
  });

  it("reads the size from width and height, or from the viewBox", () => {
    expect(svgSize('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="64" height="32">')).toEqual({
      width: 64,
      height: 32,
    });
    expect(svgSize("<svg viewBox='0 0 24 12' xmlns='http://www.w3.org/2000/svg'></svg>")).toEqual({ width: 24, height: 12 });
    expect(svgSize('<svg width="100%" height="100%" viewBox="-5 -5 300,100">')).toEqual({ width: 300, height: 100 });
    expect(svgSize('<svg width="48px" viewBox="0 0 24 12">')).toEqual({ width: 48, height: 24 });
    expect(svgSize('<svg height="10" viewBox="0 0 30 20">')).toEqual({ width: 15, height: 10 });
  });

  it("gives up when the SVG says nothing about its size", () => {
    expect(svgSize("<svg xmlns='http://www.w3.org/2000/svg'><rect/></svg>")).toBeUndefined();
    expect(svgSize('<svg width="10em" height="2em">')).toBeUndefined();
    expect(svgSize('<svg viewBox="0 0 0 10">')).toBeUndefined();
    expect(svgSize("not an svg")).toBeUndefined();
  });
});

describe("isSquare", () => {
  it("allows one percent of difference", () => {
    expect(isSquare({ width: 512, height: 512 })).toBe(true);
    expect(isSquare({ width: 1000, height: 992 })).toBe(true);
    expect(isSquare({ width: 1000, height: 980 })).toBe(false);
  });
});

describe("site files", () => {
  it("lists the app icons in the manifest", () => {
    expect(JSON.parse(manifest)).toEqual({
      icons: [
        { src: "/icon-192.png", type: "image/png", sizes: "192x192" },
        { src: "/icon-512.png", type: "image/png", sizes: "512x512" },
      ],
    });
  });

  it("adds the SVG link only when there is an SVG", () => {
    expect(linkTags(false)).toBe(
      [
        '<link rel="icon" href="/favicon.ico" sizes="32x32">',
        '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
        '<link rel="manifest" href="/manifest.webmanifest">',
      ].join("\n"),
    );
    expect(linkTags(true).split("\n")[1]).toBe('<link rel="icon" href="/icon.svg" type="image/svg+xml">');
  });
});
