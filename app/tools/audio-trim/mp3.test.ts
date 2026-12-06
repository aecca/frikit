import { describe, expect, it } from "vitest";
import { cutMp3, frameRange, indexMp3, readFrame } from "./mp3";

const bitrates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];

function frame(kbps: number, padding = 0, fill = 0) {
  const size = Math.floor((144 * kbps * 1000) / 44100) + padding;
  const bytes = new Uint8Array(size).fill(fill);
  bytes.set([0xff, 0xfb, (bitrates.indexOf(kbps) << 4) | (padding << 1), 0x44]);
  return bytes;
}

function infoFrame(name: "Xing" | "Info") {
  const bytes = frame(128);
  bytes.set([...name].map((letter) => letter.charCodeAt(0)), 36);
  return bytes;
}

function id3(size: number) {
  const bytes = new Uint8Array(10 + size);
  bytes.set([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, size >> 7, size & 0x7f]);
  return bytes;
}

function file(...parts: Uint8Array[]) {
  return new Blob(parts as BlobPart[], { type: "audio/mpeg" });
}

function frames(count: number, kbps: (index: number) => number = () => 128) {
  return Array.from({ length: count }, (_, index) => frame(kbps(index), index % 3 === 0 ? 1 : 0, 0x11));
}

describe("readFrame", () => {
  it("reads an MPEG-1 Layer III header", () => {
    expect(readFrame(frame(128), 0)).toMatchObject({ version: 3, sampleRate: 44100, bitrate: 128000, size: 417, samples: 1152, mono: false });
    expect(readFrame(frame(128, 1), 0)?.size).toBe(418);
  });

  it("rejects anything that is not MP3 audio", () => {
    expect(readFrame(Uint8Array.from([0xff, 0xfb, 0x00, 0x44]), 0)).toBeNull();
    expect(readFrame(Uint8Array.from([0xff, 0xfd, 0x90, 0x44]), 0)).toBeNull();
    expect(readFrame(Uint8Array.from([0x49, 0x44, 0x33, 0x04]), 0)).toBeNull();
  });
});

describe("indexMp3", () => {
  it("skips the tag and the Info frame and stops before the trailing tag", async () => {
    const tag = id3(300);
    const audio = frames(50);
    const trailing = new Uint8Array(128).fill(0x54);
    const index = await indexMp3(file(tag, infoFrame("Info"), ...audio, trailing));
    const audioBytes = audio.reduce((sum, part) => sum + part.length, 0);
    expect(index?.tagEnd).toBe(310);
    expect(index?.offsets.length).toBe(50);
    expect(index?.offsets[0]).toBe(310 + 417);
    expect(index?.end).toBe(310 + 417 + audioBytes);
    expect(index?.variable).toBe(false);
  });

  it("finds its way back after garbage between frames", async () => {
    const before = frames(10);
    const after = frames(10);
    const index = await indexMp3(file(...before, new Uint8Array(700).fill(0x22), ...after));
    expect(index?.offsets.length).toBe(20);
  });

  it("returns nothing for a file without MP3 frames", async () => {
    expect(await indexMp3(file(new Uint8Array(5000).fill(7)))).toBeNull();
  });
});

describe("cutMp3", () => {
  it("keeps the tag and the frames of the chosen part", async () => {
    const tag = id3(100);
    const audio = frames(200);
    const blob = file(tag, ...audio);
    const index = await indexMp3(blob);
    if (!index) throw new Error("no index");
    const frameLength = 1152 / 44100;
    const { first, last } = frameRange(index, 1, 3);
    expect([first, last]).toEqual([Math.round(1 / frameLength), Math.round(3 / frameLength)]);
    const cut = cutMp3(blob, index, 1, 3);
    const expected = audio.slice(first, last).reduce((sum, part) => sum + part.length, 0);
    expect(cut.blob.size).toBe(110 + expected);
    expect(cut.duration).toBeCloseTo((last - first) * frameLength);
    const bytes = new Uint8Array(await cut.blob.arrayBuffer());
    expect(Array.from(bytes.subarray(0, 3))).toEqual([0x49, 0x44, 0x33]);
    expect(readFrame(bytes, 110)?.bitrate).toBe(128000);
  });

  it("writes a new Xing frame for variable bitrate files", async () => {
    const audio = frames(120, (index) => (index % 2 ? 192 : 128));
    const blob = file(infoFrame("Xing"), ...audio);
    const index = await indexMp3(blob);
    if (!index) throw new Error("no index");
    expect(index.variable).toBe(true);
    const cut = cutMp3(blob, index, 0.5, 2.5);
    const { first, last } = frameRange(index, 0.5, 2.5);
    const bytes = new Uint8Array(await cut.blob.arrayBuffer());
    const xing = readFrame(bytes, 0);
    expect(xing?.sampleRate).toBe(44100);
    expect(String.fromCharCode(...bytes.subarray(36, 40))).toBe("Xing");
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(44)).toBe(last - first);
    expect(view.getUint32(48)).toBe(bytes.length);
    const toc = Array.from(bytes.subarray(52, 152));
    expect(toc[0]).toBe(0);
    expect(toc[50]).toBeGreaterThan(110);
    expect(toc[50]).toBeLessThan(146);
    expect(toc.every((value, position) => position === 0 || value >= toc[position - 1])).toBe(true);
    expect(readFrame(bytes, xing?.size ?? 0)).not.toBeNull();
    const reindexed = await indexMp3(cut.blob);
    expect(reindexed?.offsets.length).toBe(last - first);
  });
});
