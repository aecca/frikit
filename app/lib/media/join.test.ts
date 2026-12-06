import { describe, expect, it } from "vitest";
import { clipOffsets, hexOf, joinChannels, joinSampleRate, mixChannels, PacketOrder, Resampler, sameSignature } from "./join";

function ramp(length: number, from = 0) {
  return Float32Array.from({ length }, (_, index) => from + index);
}

function resampleAll(input: Float32Array, from: number, to: number, chunk: number) {
  const resampler = new Resampler(from, to, 1);
  const parts: number[] = [];
  for (let start = 0; start < input.length; start += chunk) {
    parts.push(...resampler.push([input.subarray(start, start + chunk)])[0]);
  }
  return parts;
}

describe("clipOffsets", () => {
  it("places clips back to back", () => {
    expect(clipOffsets([2, 3.5, 1])).toEqual({ offsets: [0, 2, 5.5], total: 6.5 });
  });

  it("adds the pause between clips but not after the last one", () => {
    expect(clipOffsets([2, 3], 0.5)).toEqual({ offsets: [0, 2.5], total: 5.5 });
    expect(clipOffsets([4], 1)).toEqual({ offsets: [0], total: 4 });
  });

  it("ignores negative lengths and pauses", () => {
    expect(clipOffsets([-1, 2], -3)).toEqual({ offsets: [0, 0], total: 2 });
  });

  it("handles an empty list", () => {
    expect(clipOffsets([], 1)).toEqual({ offsets: [], total: 0 });
  });
});

describe("sameSignature", () => {
  it("is true only when every signature exists and matches", () => {
    expect(sameSignature(["avc|1920|a1", "avc|1920|a1"])).toBe(true);
    expect(sameSignature(["opus"])).toBe(true);
    expect(sameSignature(["avc|1920|a1", "avc|1920|b2"])).toBe(false);
    expect(sameSignature(["avc", null])).toBe(false);
    expect(sameSignature([null, null])).toBe(false);
    expect(sameSignature([undefined])).toBe(false);
    expect(sameSignature([])).toBe(false);
  });
});

describe("joinChannels", () => {
  it("keeps mono only when every clip is mono", () => {
    expect(joinChannels([1, 1])).toBe(1);
    expect(joinChannels([1, 2])).toBe(2);
    expect(joinChannels([6])).toBe(2);
    expect(joinChannels([])).toBe(1);
  });
});

describe("joinSampleRate", () => {
  it("uses the rates each encoder accepts", () => {
    expect(joinSampleRate("aac", [16000])).toBe(44100);
    expect(joinSampleRate("aac", [44100, 22050])).toBe(44100);
    expect(joinSampleRate("aac", [48000, 44100])).toBe(48000);
    expect(joinSampleRate("aac", [96000])).toBe(48000);
    expect(joinSampleRate("opus", [8000, 44100])).toBe(48000);
  });

  it("keeps low rates for MP3 when every clip is low", () => {
    expect(joinSampleRate("mp3", [16000, 16000])).toBe(16000);
    expect(joinSampleRate("mp3", [11000])).toBe(11025);
    expect(joinSampleRate("mp3", [44100, 22050])).toBe(44100);
    expect(joinSampleRate("mp3", [96000])).toBe(48000);
  });

  it("keeps the highest rate for WAV", () => {
    expect(joinSampleRate("pcm-s16", [96000, 44100])).toBe(96000);
    expect(joinSampleRate("pcm-s16", [4000])).toBe(8000);
    expect(joinSampleRate("pcm-s16", [])).toBe(48000);
  });
});

describe("hexOf", () => {
  it("reads buffers and views", () => {
    expect(hexOf(new Uint8Array([0, 15, 255]))).toBe("000fff");
    expect(hexOf(new Uint8Array([1, 2]).buffer)).toBe("0102");
    expect(hexOf(new DataView(new Uint8Array([9, 10, 11, 12]).buffer, 1, 2))).toBe("0a0b");
    expect(hexOf(undefined)).toBe("");
  });
});

describe("mixChannels", () => {
  const left = Float32Array.from([1, 0.5, -1]);
  const right = Float32Array.from([0, 0.5, 1]);

  it("leaves matching layouts alone", () => {
    const planes = [left, right];
    expect(mixChannels(planes, 2)).toBe(planes);
  });

  it("averages stereo into mono", () => {
    expect(Array.from(mixChannels([left, right], 1)[0])).toEqual([0.5, 0.5, 0]);
  });

  it("copies mono into both sides", () => {
    const [a, b] = mixChannels([left], 2);
    expect(Array.from(a)).toEqual(Array.from(left));
    expect(Array.from(b)).toEqual(Array.from(left));
  });

  it("folds 5.1 down without the bass channel", () => {
    const one = (value: number) => Float32Array.from([value]);
    const planes = [one(0.1), one(0.2), one(0.3), one(0.9), one(0.4), one(0.5)];
    const [l, r] = mixChannels(planes, 2);
    expect(l[0]).toBeCloseTo(0.1 + Math.SQRT1_2 * 0.7, 5);
    expect(r[0]).toBeCloseTo(0.2 + Math.SQRT1_2 * 0.8, 5);
    expect(mixChannels(planes, 1)[0][0]).toBeCloseTo(Math.SQRT1_2 * 0.3 + 0.3 + 0.45, 5);
  });

  it("folds quad down", () => {
    const one = (value: number) => Float32Array.from([value]);
    const planes = [one(0.2), one(0.4), one(0.6), one(0.8)];
    expect(mixChannels(planes, 2).map((channel) => channel[0])).toEqual([
      expect.closeTo(0.4, 5),
      expect.closeTo(0.6, 5),
    ]);
    expect(mixChannels(planes, 1)[0][0]).toBeCloseTo(0.5, 5);
  });

  it("keeps the front pair of other layouts", () => {
    const center = Float32Array.from([0.3, 0.3, 0.3]);
    expect(mixChannels([left, right, center], 2)).toEqual([left, right]);
    expect(mixChannels([left, right, center], 1)[0][0]).toBeCloseTo(1.3 / 3, 5);
  });
});

describe("Resampler", () => {
  it("passes audio through when the rate does not change", () => {
    const input = ramp(10);
    const resampler = new Resampler(44100, 44100, 1);
    expect(resampler.push([input])[0]).toBe(input);
  });

  it("interpolates between samples when raising the rate", () => {
    expect(resampleAll(ramp(5), 1, 2, 5)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
  });

  it("drops samples when lowering the rate", () => {
    expect(resampleAll(ramp(9), 3, 1, 9)).toEqual([0, 3, 6]);
  });

  it("gives the same result whatever the chunk size", () => {
    const input = Float32Array.from({ length: 4800 }, (_, index) => Math.sin(index / 7));
    const whole = resampleAll(input, 48000, 44100, input.length);
    for (const chunk of [1, 7, 128, 1000]) {
      const parts = resampleAll(input, 48000, 44100, chunk);
      expect(parts.length).toBe(whole.length);
      parts.forEach((value, index) => expect(value).toBeCloseTo(whole[index], 5));
    }
  });

  it("keeps the length in proportion to the rates", () => {
    const length = resampleAll(new Float32Array(48000), 48000, 16000, 1024).length;
    expect(Math.abs(length - 16000)).toBeLessThanOrEqual(1);
    const longer = resampleAll(new Float32Array(22050), 22050, 48000, 512).length;
    expect(Math.abs(longer - 48000)).toBeLessThanOrEqual(3);
  });

  it("resamples every channel the same way", () => {
    const resampler = new Resampler(1, 2, 2);
    const [a, b] = resampler.push([ramp(3), ramp(3, 10)]);
    expect(Array.from(a)).toEqual([0, 0.5, 1, 1.5]);
    expect(Array.from(b)).toEqual([10, 10.5, 11, 11.5]);
  });

  it("returns empty planes for empty input", () => {
    const resampler = new Resampler(48000, 44100, 2);
    expect(resampler.push([new Float32Array(0), new Float32Array(0)]).map((plane) => plane.length)).toEqual([0, 0]);
  });
});

describe("PacketOrder", () => {
  it("starts with a key packet", () => {
    const order = new PacketOrder();
    expect(order.accept(0, false)).toBe(false);
    expect(order.accept(0, true)).toBe(true);
  });

  it("lets reordered frames through inside a group", () => {
    const order = new PacketOrder();
    expect(order.accept(0, true)).toBe(true);
    expect(order.accept(0.1, false)).toBe(true);
    expect(order.accept(0.033, false)).toBe(true);
    expect(order.accept(0.066, false)).toBe(true);
  });

  it("rejects a key packet that goes back in time", () => {
    const order = new PacketOrder();
    order.accept(0, true);
    order.accept(2, false);
    expect(order.accept(1.5, true)).toBe(false);
    expect(order.accept(2.1, true)).toBe(true);
  });

  it("rejects frames older than the previous group", () => {
    const order = new PacketOrder();
    order.accept(0, true);
    order.accept(1, false);
    order.accept(2, true);
    expect(order.accept(0.5, false)).toBe(false);
    expect(order.accept(1.5, false)).toBe(true);
  });
});
