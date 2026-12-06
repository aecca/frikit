import { describe, expect, it } from "vitest";
import { decimate, filterReach, interpolate, sourceRate, speechRate } from "./resample";

function tone(frequency: number, seconds: number) {
  return Float32Array.from({ length: sourceRate * seconds }, (_, index) => Math.sin((2 * Math.PI * frequency * index) / sourceRate));
}

function peak(samples: Float32Array) {
  return samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
}

describe("decimate", () => {
  it("turns 48 kHz into 16 kHz", () => {
    expect(decimate(tone(440, 1), 0, sourceRate)).toHaveLength(16000);
    expect(decimate(new Float32Array(10), 0, 10)).toHaveLength(3);
    expect(decimate(new Float32Array(0), 0, 0)).toHaveLength(0);
  });

  it("keeps speech frequencies and silence", () => {
    const voice = decimate(tone(1000, 1), 0, sourceRate);
    expect(peak(voice.subarray(100, -100))).toBeGreaterThan(0.98);
    expect(peak(decimate(new Float32Array(4800), 0, 4800))).toBe(0);
    const level = decimate(new Float32Array(4800).fill(0.5), 0, 4800);
    expect(level[800]).toBeCloseTo(0.5, 4);
  });

  it("removes what would fold back above 8 kHz", () => {
    expect(peak(decimate(tone(12000, 1), 0, sourceRate).subarray(100, -100))).toBeLessThan(0.01);
    expect(peak(decimate(tone(20000, 1), 0, sourceRate).subarray(100, -100))).toBeLessThan(0.01);
  });

  it("gives the same samples when read in pieces with the filter margin", () => {
    const input = tone(700, 1);
    const whole = decimate(input, 0, sourceRate);
    const first = 24000;
    const start = first - filterReach;
    const piece = decimate(input.subarray(start, first + 12000 + filterReach), first - start, 12000);
    expect(Array.from(piece).map((value) => value.toFixed(5))).toEqual(
      Array.from(whole.subarray(8000, 12000)).map((value) => value.toFixed(5)),
    );
  });
});

describe("interpolate", () => {
  const wave = (frequency: number, rate: number, length: number) =>
    Float32Array.from({ length }, (_, index) => Math.sin((2 * Math.PI * frequency * index) / rate));

  function largestGap(left: Float32Array, right: Float32Array) {
    return left.reduce((max, value, index) => Math.max(max, Math.abs(value - right[index])), 0);
  }

  it("turns 16 kHz into 48 kHz without mirrored tones", () => {
    const input = wave(4000, speechRate, speechRate);
    const output = interpolate(input, 0, input.length);
    expect(output).toHaveLength(sourceRate);
    const ideal = wave(4000, sourceRate, sourceRate);
    expect(largestGap(output.subarray(300, -300), ideal.subarray(300, -300))).toBeLessThan(0.01);
  });

  it("gives the same samples when read in pieces with the filter margin", () => {
    const input = wave(900, speechRate, speechRate);
    const whole = interpolate(input, 0, input.length);
    const reach = Math.ceil(filterReach / 3);
    const piece = interpolate(input.subarray(4000 - reach, 6000 + reach), reach, 2000);
    expect(largestGap(piece, whole.subarray(12000, 18000))).toBeLessThan(1e-6);
  });
});
