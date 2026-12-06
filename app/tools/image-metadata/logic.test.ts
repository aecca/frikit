import { describe, expect, it } from "vitest";
import { inspectImage, isClean } from "~/lib/metadata";
import { cleanedName, cleanFile, placeText, readPhoto, readReport } from "./logic";

const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0));
const segment = (marker: number, payload: number[]) => {
  const length = payload.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...payload];
};
const frame = segment(0xc0, [8, 0, 2, 0, 2, 1, 1, 0x11, 0]);

describe("placeText", () => {
  const lima = { latitude: -12.0464, longitude: -77.0428 };
  const madrid = { latitude: 40.4168, longitude: 3.7038 };
  const spanish = { north: "N", south: "S", east: "E", west: "O" };
  const portuguese = { north: "N", south: "S", east: "L", west: "O" };
  const english = { north: "N", south: "S", east: "E", west: "W" };

  it("writes the coordinates with the given letters", () => {
    expect(placeText(lima, spanish, "es-419")).toBe("12.0464° S, 77.0428° O");
    expect(placeText(lima, portuguese, "pt-BR")).toBe("12,0464° S, 77,0428° O");
    expect(placeText(lima, english, "en-US")).toBe("12.0464° S, 77.0428° W");
    expect(placeText(madrid, spanish, "es-419")).toBe("40.4168° N, 3.7038° E");
    expect(placeText(madrid, portuguese, "pt-BR")).toBe("40,4168° N, 3,7038° L");
    expect(placeText(madrid, english, "en-US")).toBe("40.4168° N, 3.7038° E");
  });

  it("rounds to four decimals, about ten meters", () => {
    expect(placeText({ latitude: -12.046219444, longitude: -77.028666667 }, english, "en-US")).toBe("12.0462° S, 77.0287° W");
  });
});

describe("readReport", () => {
  const noise = new Uint8Array([0xa5, 0x6f, 0x0d, 0x15, 0xf8, 0x7b, 0x23, 0x16, 0xdb, 0xc3, 0x58, 0xcb, 0xb0, 0xfa, 0xdb, 0xea]);

  it("calls a photo that isn't what its name says broken, and other formats unsupported", () => {
    expect(readReport(noise, "foto.jpg")).toEqual({ status: "broken" });
    expect(readReport(noise, "IMG_0001.HEIC")).toEqual({ status: "broken" });
    expect(readReport(noise, "animacion.gif")).toEqual({ status: "unsupported" });
  });

  it("reads a photo whatever its name", () => {
    const photo = new Uint8Array([0xff, 0xd8, ...frame, 0xff, 0xd9]);
    expect(readReport(photo, "foto.png")).toEqual({ status: "ready", kind: "jpeg", other: false });
  });
});

describe("readPhoto", () => {
  const noise = new Uint8Array([0xa5, 0x6f, 0x0d, 0x15, 0xf8, 0x7b, 0x23, 0x16]);

  it("reads every data block of a photo", () => {
    const photo = new Uint8Array([0xff, 0xd8, ...segment(0xfe, ascii("Casa de la abuela")), ...frame, 0xff, 0xd9]);
    expect(readPhoto(photo, "foto.jpg")).toEqual({
      status: "ready",
      metadata: { kind: "jpeg", tags: [], blocks: [{ kind: "comment", text: "Casa de la abuela", size: 17 }] },
    });
  });

  it("tells a broken photo from a format it can't clean", () => {
    expect(readPhoto(noise, "foto.jpg")).toEqual({ status: "broken" });
    expect(readPhoto(noise, "animacion.gif")).toEqual({ status: "unsupported" });
  });
});

describe("cleanedName", () => {
  it("keeps the name, and gives iPhone photos the JPG extension they are saved with", () => {
    expect(cleanedName("foto.jpg", "jpeg")).toBe("foto.jpg");
    expect(cleanedName("captura.PNG", "png")).toBe("captura.PNG");
    expect(cleanedName("IMG_0001.HEIC", "heif")).toBe("IMG_0001.jpg");
  });
});

describe("cleanFile", () => {
  it("removes the data from a JPEG without touching the image", async () => {
    const photo = new Uint8Array([
      0xff,
      0xd8,
      ...segment(0xfe, ascii("Casa de la abuela")),
      ...segment(0xe1, [...ascii("http://ns.adobe.com/xap/1.0/\0"), ...ascii("<x:xmpmeta>Lima</x:xmpmeta>")]),
      ...frame,
      0xff,
      0xd9,
    ]);
    expect(isClean(inspectImage(photo))).toBe(false);
    const cleaned = await cleanFile(new Blob([photo]), "jpeg");
    expect(cleaned?.type).toBe("image/jpeg");
    const bytes = new Uint8Array((await cleaned?.arrayBuffer()) ?? new ArrayBuffer(0));
    expect(Array.from(bytes)).toEqual([0xff, 0xd8, ...frame, 0xff, 0xd9]);
    expect(isClean(inspectImage(bytes))).toBe(true);
  });

  it("gives nothing back for a file it can't read", async () => {
    expect(await cleanFile(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff])]), "jpeg")).toBeUndefined();
  });
});
