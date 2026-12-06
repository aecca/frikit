type Mp3Frame = {
  version: number;
  sampleRateIndex: number;
  sampleRate: number;
  bitrate: number;
  size: number;
  samples: number;
  mono: boolean;
  crc: boolean;
  mode: number;
};

export type Mp3Index = {
  tagEnd: number;
  first: Mp3Frame;
  offsets: Float64Array;
  end: number;
  variable: boolean;
};

const bitratesV1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const bitratesV2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const sampleRates: Record<number, number[]> = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
const chunkSize = 1 << 20;
const searchLimit = 1 << 16;

function frameSize(version: number, bitrate: number, sampleRate: number, padding: number) {
  return Math.floor(((version === 3 ? 144 : 72) * bitrate) / sampleRate) + padding;
}

export function readFrame(bytes: Uint8Array, at: number): Mp3Frame | null {
  if (at < 0 || at + 4 > bytes.length) return null;
  const second = bytes[at + 1];
  const third = bytes[at + 2];
  if (bytes[at] !== 0xff || (second & 0xe0) !== 0xe0) return null;
  const version = (second >> 3) & 3;
  if (version === 1 || ((second >> 1) & 3) !== 1) return null;
  const bitrateIndex = third >> 4;
  const sampleRateIndex = (third >> 2) & 3;
  if (bitrateIndex === 0 || bitrateIndex === 15 || sampleRateIndex === 3) return null;
  const bitrate = (version === 3 ? bitratesV1 : bitratesV2)[bitrateIndex] * 1000;
  const sampleRate = sampleRates[version][sampleRateIndex];
  return {
    version,
    sampleRateIndex,
    sampleRate,
    bitrate,
    size: frameSize(version, bitrate, sampleRate, (third >> 1) & 1),
    samples: version === 3 ? 1152 : 576,
    mono: bytes[at + 3] >> 6 === 3,
    crc: (second & 1) === 0,
    mode: bytes[at + 3],
  };
}

function sideInfoSize(frame: Pick<Mp3Frame, "version" | "mono">) {
  if (frame.version === 3) return frame.mono ? 17 : 32;
  return frame.mono ? 9 : 17;
}

function sameStream(a: Mp3Frame, b: Mp3Frame) {
  return a.version === b.version && a.sampleRate === b.sampleRate;
}

function text(bytes: Uint8Array, at: number, length: number) {
  return String.fromCharCode(...bytes.subarray(at, at + length));
}

function isInfoFrame(bytes: Uint8Array, at: number, frame: Mp3Frame) {
  const tag = at + 4 + (frame.crc ? 2 : 0) + sideInfoSize(frame);
  const name = text(bytes, tag, 4);
  return name === "Xing" || name === "Info" || text(bytes, at + 36, 4) === "VBRI";
}

function tagLength(bytes: Uint8Array) {
  if (bytes.length < 10 || text(bytes, 0, 3) !== "ID3") return 0;
  const size = ((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f);
  return 10 + size + (bytes[5] & 0x10 ? 10 : 0);
}

class Reader {
  private bytes = new Uint8Array(0);
  private start = 0;

  constructor(private readonly blob: Blob) {}

  get size() {
    return this.blob.size;
  }

  async window(at: number, length: number) {
    if (at < this.start || at + length > this.start + this.bytes.length) {
      const end = Math.min(this.blob.size, at + Math.max(length, chunkSize));
      this.bytes = new Uint8Array(await this.blob.slice(at, end).arrayBuffer());
      this.start = at;
    }
    return { bytes: this.bytes, offset: at - this.start };
  }
}

async function findFrame(reader: Reader, from: number, like?: Mp3Frame) {
  const { bytes, offset } = await reader.window(from, searchLimit + 4096);
  const limit = Math.min(bytes.length - 4, offset + searchLimit);
  for (let at = offset; at < limit; at += 1) {
    const frame = readFrame(bytes, at);
    if (!frame || (like && !sameStream(frame, like))) continue;
    const next = readFrame(bytes, at + frame.size);
    const fitsAtEnd = at + frame.size === bytes.length && from + (at - offset) + frame.size === reader.size;
    if ((next && sameStream(next, frame)) || fitsAtEnd) return { at: from + (at - offset), frame };
  }
  return null;
}

export async function indexMp3(blob: Blob): Promise<Mp3Index | null> {
  const reader = new Reader(blob);
  let tagEnd = 0;
  for (;;) {
    const { bytes, offset } = await reader.window(tagEnd, 10);
    const length = tagLength(bytes.subarray(offset, offset + 10));
    if (length === 0) break;
    tagEnd += length;
  }
  const found = await findFrame(reader, tagEnd);
  if (!found) return null;
  const head = await reader.window(found.at, found.frame.size);
  let at = found.at;
  if (isInfoFrame(head.bytes, head.offset, found.frame)) at += found.frame.size;

  const offsets: number[] = [];
  let first: Mp3Frame | null = null;
  let variable = false;
  while (at + 4 <= reader.size) {
    const { bytes, offset } = await reader.window(at, 4);
    let position = offset;
    while (position + 4 <= bytes.length) {
      const frame = readFrame(bytes, position);
      if (!frame || !sameStream(frame, first ?? found.frame) || at + frame.size > reader.size) break;
      first ??= frame;
      if (frame.bitrate !== first.bitrate) variable = true;
      offsets.push(at);
      at += frame.size;
      position += frame.size;
    }
    if (at + 4 > reader.size || position + 4 > bytes.length) continue;
    const next = await findFrame(reader, at + 1, first ?? found.frame);
    if (!next) break;
    at = next.at;
  }
  if (!first) return null;
  return { tagEnd, first, offsets: Float64Array.from(offsets), end: at, variable };
}

export function frameDuration(index: Mp3Index) {
  return index.first.samples / index.first.sampleRate;
}

export function frameRange(index: Mp3Index, start: number, end: number) {
  const count = index.offsets.length;
  const duration = frameDuration(index);
  const first = Math.min(count - 1, Math.max(0, Math.round(start / duration)));
  const last = Math.min(count, Math.max(first + 1, Math.round(end / duration)));
  return { first, last };
}

function xingFrame(index: Mp3Index, first: number, last: number) {
  const { version, sampleRateIndex, sampleRate, mono, mode } = index.first;
  const table = version === 3 ? bitratesV1 : bitratesV2;
  const tag = 4 + sideInfoSize({ version, mono });
  const needed = tag + 16 + 100;
  let bitrateIndex = 1;
  while (bitrateIndex < 14 && frameSize(version, table[bitrateIndex] * 1000, sampleRate, 0) < needed) bitrateIndex += 1;
  const size = frameSize(version, table[bitrateIndex] * 1000, sampleRate, 0);
  const frame = new Uint8Array(size);
  const view = new DataView(frame.buffer);
  frame[0] = 0xff;
  frame[1] = 0xe0 | (version << 3) | (1 << 1) | 1;
  frame[2] = (bitrateIndex << 4) | (sampleRateIndex << 2);
  frame[3] = mode;
  const from = index.offsets[first];
  const to = last < index.offsets.length ? index.offsets[last] : index.end;
  const count = last - first;
  const total = size + (to - from);
  frame.set([0x58, 0x69, 0x6e, 0x67], tag);
  view.setUint32(tag + 4, 7);
  view.setUint32(tag + 8, count);
  view.setUint32(tag + 12, total);
  for (let percent = 0; percent < 100; percent += 1) {
    const frameAt = first + Math.min(count - 1, Math.floor((percent / 100) * count));
    frame[tag + 16 + percent] = Math.min(255, Math.floor((256 * (size + index.offsets[frameAt] - from)) / total));
  }
  return frame;
}

export function cutMp3(blob: Blob, index: Mp3Index, start: number, end: number) {
  const { first, last } = frameRange(index, start, end);
  const from = index.offsets[first];
  const to = last < index.offsets.length ? index.offsets[last] : index.end;
  const parts: BlobPart[] = [];
  if (index.tagEnd > 0) parts.push(blob.slice(0, index.tagEnd));
  if (index.variable) parts.push(xingFrame(index, first, last));
  parts.push(blob.slice(from, to));
  return { blob: new Blob(parts, { type: "audio/mpeg" }), duration: (last - first) * frameDuration(index) };
}
