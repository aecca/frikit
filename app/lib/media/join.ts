import type { JoinAudio } from "./types";

const mp3Rates = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];

export function clipOffsets(lengths: number[], gap = 0) {
  const pause = Math.max(0, gap);
  const offsets: number[] = [];
  let at = 0;
  for (const length of lengths) {
    offsets.push(at);
    at += Math.max(0, length) + pause;
  }
  return { offsets, total: lengths.length > 0 ? at - pause : 0 };
}

export function sameSignature(values: (string | null | undefined)[]) {
  const [first] = values;
  return values.length > 0 && typeof first === "string" && values.every((value) => value === first);
}

export function joinChannels(counts: number[]) {
  return counts.some((count) => count > 1) ? 2 : 1;
}

export function joinSampleRate(codec: JoinAudio["codec"], rates: number[]) {
  const highest = rates.length > 0 ? Math.max(...rates) : 48000;
  if (codec === "opus") return 48000;
  if (codec === "aac") return highest > 44100 ? 48000 : 44100;
  if (codec === "mp3") return mp3Rates.find((rate) => rate >= highest) ?? 48000;
  return Math.min(Math.max(8000, highest), 192000);
}

export function hexOf(source: AllowSharedBufferSource | undefined) {
  if (!source) return "";
  const bytes = ArrayBuffer.isView(source)
    ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
    : new Uint8Array(source);
  let text = "";
  for (const byte of bytes) text += byte.toString(16).padStart(2, "0");
  return text;
}

function plane(frames: number, value: (frame: number) => number) {
  const result = new Float32Array(frames);
  for (let frame = 0; frame < frames; frame += 1) result[frame] = value(frame);
  return result;
}

function surround(planes: Float32Array[], frames: number, target: number) {
  const [l, r, c, , sl, sr] = planes;
  if (target === 1) return [plane(frames, (i) => Math.SQRT1_2 * (l[i] + r[i]) + c[i] + 0.5 * (sl[i] + sr[i]))];
  return [plane(frames, (i) => l[i] + Math.SQRT1_2 * (c[i] + sl[i])), plane(frames, (i) => r[i] + Math.SQRT1_2 * (c[i] + sr[i]))];
}

function quad(planes: Float32Array[], frames: number, target: number) {
  const [l, r, sl, sr] = planes;
  if (target === 1) return [plane(frames, (i) => 0.25 * (l[i] + r[i] + sl[i] + sr[i]))];
  return [plane(frames, (i) => 0.5 * (l[i] + sl[i])), plane(frames, (i) => 0.5 * (r[i] + sr[i]))];
}

export function mixChannels(planes: Float32Array[], target: number): Float32Array[] {
  const source = planes.length;
  if (source === target || source === 0) return planes;
  const frames = planes[0].length;
  if (source === 6) return surround(planes, frames, target);
  if (source === 4) return quad(planes, frames, target);
  if (source === 1) return Array.from({ length: target }, () => planes[0]);
  if (target === 1) return [plane(frames, (i) => planes.reduce((sum, channel) => sum + channel[i], 0) / source)];
  return planes.slice(0, target);
}

export class Resampler {
  private readonly step: number;
  private received = 0;
  private produced = 0;
  private last: number[];

  constructor(from: number, to: number, channels: number) {
    this.step = from / to;
    this.last = new Array<number>(channels).fill(0);
  }

  push(planes: Float32Array[]): Float32Array[] {
    const frames = planes[0]?.length ?? 0;
    if (frames === 0) return planes.map(() => new Float32Array(0));
    if (this.step === 1) return planes;
    const end = this.received + frames;
    const count = Math.max(0, Math.ceil((end - 1) / this.step) - this.produced);
    const output = planes.map(() => new Float32Array(count));
    for (let index = 0; index < count; index += 1) {
      const position = (this.produced + index) * this.step - this.received;
      const frame = Math.floor(position);
      const fraction = position - frame;
      for (let channel = 0; channel < planes.length; channel += 1) {
        const plane = planes[channel];
        const before = frame < 0 ? this.last[channel] : plane[frame];
        output[channel][index] = before + (plane[frame + 1] - before) * fraction;
      }
    }
    this.produced += count;
    this.received = end;
    planes.forEach((plane, channel) => {
      this.last[channel] = plane[frames - 1];
    });
    return output;
  }
}

export class PacketOrder {
  private latest: number | null = null;
  private beforeKey: number | null = null;

  accept(timestamp: number, key: boolean) {
    if (this.latest === null && !key) return false;
    const floor = key ? this.latest : this.beforeKey;
    if (floor !== null && timestamp < floor) return false;
    if (key) this.beforeKey = this.latest;
    this.latest = Math.max(this.latest ?? -Infinity, timestamp);
    return true;
  }
}
