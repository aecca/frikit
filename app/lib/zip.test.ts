import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { crc32, dosStamp, fitsInZip, zipBlobs } from "./zip";

const encoder = new TextEncoder();

describe("crc32", () => {
  it("matches the standard check value", () => {
    expect(crc32(encoder.encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it("continues across chunks", () => {
    const whole = crc32(encoder.encode("hola mundo"));
    expect(crc32(encoder.encode(" mundo"), crc32(encoder.encode("hola")))).toBe(whole);
  });
});

describe("dosStamp", () => {
  it("packs the local date and time", () => {
    expect(dosStamp(new Date(2026, 11, 4, 21, 30, 59))).toEqual({
      time: (21 << 11) | (30 << 5) | 29,
      day: (46 << 9) | (12 << 5) | 4,
    });
  });
});

describe("zipBlobs", () => {
  it("stores every file as it is, with unique names", async () => {
    const audio = new Uint8Array(300_000).map((_, index) => (index * 31) % 251);
    const zip = await zipBlobs(
      [
        { name: "canción.mp3", blob: new Blob([audio]) },
        { name: "canción.mp3", blob: new Blob([encoder.encode("otra")]) },
        { name: "vacío.wav", blob: new Blob([]) },
      ],
      new Date(2026, 11, 4),
    );
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(Object.keys(files)).toEqual(["canción.mp3", "canción (2).mp3", "vacío.wav"]);
    expect(files["canción.mp3"]).toEqual(audio);
    expect(new TextDecoder().decode(files["canción (2).mp3"])).toBe("otra");
    expect(files["vacío.wav"].length).toBe(0);
    expect(zip.type).toBe("application/zip");
  });
});

describe("fitsInZip", () => {
  it("keeps the archive under 4 GB, since it has no ZIP64", () => {
    expect(fitsInZip([5_000_000, 12_000_000])).toBe(true);
    expect(fitsInZip([2 ** 32 - 1025])).toBe(true);
    expect(fitsInZip([2 ** 32 - 1024])).toBe(false);
    expect(fitsInZip([2 ** 31, 2 ** 31])).toBe(false);
    expect(fitsInZip(new Array<number>(65_535).fill(1))).toBe(false);
  });
});
