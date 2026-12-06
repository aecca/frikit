import { describe, expect, it } from "vitest";
import { readWavLayout, toFloat, toInt16, wavFile } from "./wav";

async function head(blob: Blob) {
  return new Uint8Array(await blob.arrayBuffer());
}

describe("wav", () => {
  it("reads back the layout of the files it writes", async () => {
    const file = wavFile([new Int16Array([0, 1000]), new Int16Array([-1000, 32767])], 16000);
    expect(file.type).toBe("audio/wav");
    expect(file.size).toBe(52);
    expect(readWavLayout(await head(file), file.size)).toEqual({
      sampleRate: 16000,
      channels: 1,
      bitsPerSample: 16,
      dataStart: 44,
      frames: 4,
    });
  });

  it("counts frames from the file size when the length is unknown", async () => {
    const bytes = await head(wavFile([new Int16Array(10)], 48000));
    new DataView(bytes.buffer).setUint32(40, 0, true);
    expect(readWavLayout(bytes, bytes.length + 20)?.frames).toBe(20);
  });

  it("refuses what is not 16-bit WAV", async () => {
    const bytes = await head(wavFile([new Int16Array(4)], 16000));
    expect(readWavLayout(new TextEncoder().encode("ID3 not a wav file"), 18)).toBeNull();
    const eightBit = bytes.slice();
    new DataView(eightBit.buffer).setUint16(34, 8, true);
    expect(readWavLayout(eightBit, eightBit.length)).toBeNull();
    expect(readWavLayout(bytes.subarray(0, 30), 30)).toBeNull();
  });

  it("turns samples into floats between -1 and 1", () => {
    expect(Array.from(toFloat(new Int16Array([0, 16384, -32768])))).toEqual([0, 0.5, -1]);
  });

  it("turns floats back into samples, clipping what goes past full scale", () => {
    expect(Array.from(toInt16(new Float32Array([0, 0.5, -1, 1.7, -2])))).toEqual([0, 16384, -32767, 32767, -32767]);
  });
});
