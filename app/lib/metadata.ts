import { type ImageFormat, isHeifHeader } from "./image";

export type Location = { latitude: number; longitude: number };

type Exif = {
  orientation?: number;
  camera?: string;
  software?: string;
  takenAt?: number;
  location?: Location;
  personal: boolean;
};

export type MetadataKind = ImageFormat | "heif";

export type Report =
  | {
      status: "ready";
      kind: MetadataKind;
      location?: Location;
      takenAt?: number;
      camera?: string;
      software?: string;
      other: boolean;
    }
  | { status: "unsupported" }
  | { status: "broken" };

type Plan = { exif?: Exif; other: boolean; build?: () => Uint8Array<ArrayBuffer> };
type Entry = { type: number; count: number; at: number };
type Ifd = { entries: Map<number, Entry>; next: number };
type Segment = { marker: number; start: number; end: number; payload: number };
type Chunk = { type: string; start: number; end: number; data: number; size: number };
type Box = { type: string; data: number; end: number };
type Extent = { offset: number; length: number };
type Place = { method: number; extents: Extent[] };

export type ExifDirectory = "image" | "exif" | "gps" | "interop" | "thumbnail";
export type Ratio = readonly [number, number];
export type ExifValue = { text: string } | { numbers: number[] } | { ratios: Ratio[] } | { bytes: number };
export type ExifTag = { directory: ExifDirectory; tag: number; value: ExifValue };
export type MetadataBlock =
  | { kind: "xmp" | "iptc" | "mpf" | "trailer" | "segment"; size: number }
  | { kind: "comment"; text: string; size: number }
  | { kind: "text"; key: string; text: string; size: number }
  | { kind: "time"; time?: number };
export type Metadata = { kind: MetadataKind; tags: ExifTag[]; blocks: MetadataBlock[] };
type Found = { exif?: Uint8Array; blocks: MetadataBlock[] };
type NumberReader = (view: DataView, at: number, little: boolean) => number;

const decoder = new TextDecoder();
const typeSizes: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };
const identifyingTags = [0x010e, 0x013b, 0x013c, 0x8298, 0x9c9b, 0x9c9c, 0x9c9d, 0x9c9e, 0x9c9f];
const identifyingExifTags = [0x927c, 0x9286, 0xa420, 0xa430, 0xa431, 0xa435];
const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const pngMetadata = new Set(["tEXt", "zTXt", "iTXt", "eXIf", "tIME"]);
const webpMetadata = new Set(["EXIF", "XMP "]);
const pointerTags = new Map<ExifDirectory, Set<number>>([
  ["image", new Set([0x8769, 0x8825])],
  ["exif", new Set([0xa005])],
]);
const windowsTexts = new Set([0x9c9b, 0x9c9c, 0x9c9d, 0x9c9e, 0x9c9f]);
const charsetTexts = new Set(["exif:9286", "gps:1b", "gps:1c"]);
const versionTexts = new Set(["exif:9000", "exif:a000", "interop:2"]);
const xmpPrefixes = ["http://ns.adobe.com/xap/1.0/\0", "http://ns.adobe.com/xmp/extension/\0"];
const listLimit = 64;
const textLimit = 4096;
const numberReaders: Record<number, NumberReader> = {
  1: (view, at) => view.getUint8(at),
  3: (view, at, little) => view.getUint16(at, little),
  4: (view, at, little) => view.getUint32(at, little),
  6: (view, at) => view.getInt8(at),
  7: (view, at) => view.getUint8(at),
  8: (view, at, little) => view.getInt16(at, little),
  9: (view, at, little) => view.getInt32(at, little),
  11: (view, at, little) => view.getFloat32(at, little),
  12: (view, at, little) => view.getFloat64(at, little),
  13: (view, at, little) => view.getUint32(at, little),
};
const crcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function startsWith(bytes: Uint8Array, at: number, prefix: string) {
  if (at < 0 || at + prefix.length > bytes.length) return false;
  for (let index = 0; index < prefix.length; index += 1) {
    if (bytes[at + index] !== prefix.charCodeAt(index)) return false;
  }
  return true;
}

function fourCC(bytes: Uint8Array, at: number) {
  return String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
}

function u16(bytes: Uint8Array, at: number, little: boolean) {
  return little ? bytes[at] | (bytes[at + 1] << 8) : (bytes[at] << 8) | bytes[at + 1];
}

function u32(bytes: Uint8Array, at: number, little: boolean) {
  return little
    ? bytes[at] + bytes[at + 1] * 0x100 + bytes[at + 2] * 0x10000 + bytes[at + 3] * 0x1000000
    : bytes[at] * 0x1000000 + bytes[at + 1] * 0x10000 + bytes[at + 2] * 0x100 + bytes[at + 3];
}

function concat(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function hasData(bytes: Uint8Array, from: number) {
  for (let index = from; index < bytes.length; index += 1) {
    if (bytes[index] !== 0) return true;
  }
  return false;
}

function readIfd(tiff: Uint8Array, little: boolean, offset: number | undefined): Ifd {
  const entries = new Map<number, Entry>();
  if (offset === undefined || !Number.isInteger(offset) || offset < 8 || offset + 2 > tiff.length) {
    return { entries, next: 0 };
  }
  const end = offset + 2 + u16(tiff, offset, little) * 12;
  for (let at = offset + 2; at < end && at + 12 <= tiff.length; at += 12) {
    const type = u16(tiff, at + 2, little);
    const count = u32(tiff, at + 4, little);
    const length = (typeSizes[type] ?? 0) * count;
    if (length === 0) continue;
    const valueAt = length <= 4 ? at + 8 : u32(tiff, at + 8, little);
    if (valueAt + length > tiff.length) continue;
    const tag = u16(tiff, at, little);
    if (!entries.has(tag)) entries.set(tag, { type, count, at: valueAt });
  }
  return { entries, next: end + 4 <= tiff.length ? u32(tiff, end, little) : 0 };
}

function readText(tiff: Uint8Array, entry: Entry | undefined) {
  if (!entry || (entry.type !== 2 && entry.type !== 7)) return undefined;
  const bytes = tiff.subarray(entry.at, entry.at + Math.min(entry.count, 200));
  const end = bytes.indexOf(0);
  const value = decoder
    .decode(end >= 0 ? bytes.subarray(0, end) : bytes)
    .replace(/\p{Cc}+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return value || undefined;
}

function readNumber(tiff: Uint8Array, little: boolean, entry: Entry | undefined) {
  if (entry?.type === 3) return u16(tiff, entry.at, little);
  if (entry?.type === 4 || entry?.type === 13) return u32(tiff, entry.at, little);
  return undefined;
}

function readRationals(tiff: Uint8Array, little: boolean, entry: Entry | undefined) {
  if (!entry || (entry.type !== 5 && entry.type !== 10)) return [];
  const values: number[] = [];
  for (let index = 0; index < Math.min(entry.count, 3); index += 1) {
    const at = entry.at + index * 8;
    const numerator = u32(tiff, at, little);
    const denominator = u32(tiff, at + 4, little);
    values.push(entry.type === 10 ? (numerator | 0) / (denominator | 0) : numerator / denominator);
  }
  return values;
}

function coordinate(values: number[], ref: string | undefined, negative: string, limit: number) {
  if (values.length === 0 || !values.every(Number.isFinite)) return undefined;
  const [degrees, minutes = 0, seconds = 0] = values;
  const value = Math.abs(degrees) + Math.abs(minutes) / 60 + Math.abs(seconds) / 3600;
  if (value > limit) return undefined;
  return ref?.toUpperCase().startsWith(negative) || degrees < 0 ? -value : value;
}

export function parseExifDate(value: string | undefined) {
  const match = value?.match(/^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return undefined;
  const [year, month, day, hour, minute, second] = match.slice(1).map((part) => Number(part ?? 0));
  if (year < 1000 || month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) return undefined;
  const time = Date.UTC(year, month - 1, day, hour, minute, second);
  return new Date(time).getUTCDate() === day ? time : undefined;
}

function cameraName(make: string | undefined, model: string | undefined) {
  if (!make || !model) return model ?? make;
  const brand = make.split(" ")[0].toLowerCase();
  return model.toLowerCase().startsWith(brand) ? model : `${make} ${model}`;
}

export function readExif(data: Uint8Array): Exif {
  const tiff = startsWith(data, 0, "Exif\0") ? data.subarray(6) : data;
  if (tiff.length < 8) return { personal: false };
  const little = startsWith(tiff, 0, "II");
  if ((!little && !startsWith(tiff, 0, "MM")) || u16(tiff, 2, little) !== 42) return { personal: false };
  const ifd0 = readIfd(tiff, little, u32(tiff, 4, little));
  const exif = readIfd(tiff, little, readNumber(tiff, little, ifd0.entries.get(0x8769)));
  const gps = readIfd(tiff, little, readNumber(tiff, little, ifd0.entries.get(0x8825)));
  const latitude = coordinate(readRationals(tiff, little, gps.entries.get(2)), readText(tiff, gps.entries.get(1)), "S", 90);
  const longitude = coordinate(readRationals(tiff, little, gps.entries.get(4)), readText(tiff, gps.entries.get(3)), "W", 180);
  const location =
    latitude !== undefined && longitude !== undefined && (latitude !== 0 || longitude !== 0)
      ? { latitude, longitude }
      : undefined;
  const orientation = readNumber(tiff, little, ifd0.entries.get(0x0112));
  const thumbnail = ifd0.next >= 8 && ifd0.next + 2 <= tiff.length;
  return {
    orientation: orientation !== undefined && orientation >= 1 && orientation <= 8 ? orientation : undefined,
    camera: cameraName(readText(tiff, ifd0.entries.get(0x010f)), readText(tiff, ifd0.entries.get(0x0110))),
    software: readText(tiff, ifd0.entries.get(0x0131)),
    takenAt:
      parseExifDate(readText(tiff, exif.entries.get(0x9003))) ??
      parseExifDate(readText(tiff, exif.entries.get(0x9004))) ??
      parseExifDate(readText(tiff, ifd0.entries.get(0x0132))),
    location,
    personal:
      thumbnail ||
      (gps.entries.size > 0 && !location) ||
      identifyingTags.some((tag) => ifd0.entries.has(tag)) ||
      identifyingExifTags.some((tag) => exif.entries.has(tag)),
  };
}

function cleanText(value: string) {
  return value.replace(/\p{Cc}+/gu, " ").replace(/\s+/g, " ").trim();
}

function decodeAs(bytes: Uint8Array, label: string) {
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return "";
  }
}

function plainText(bytes: Uint8Array) {
  const end = bytes.indexOf(0);
  const cut = bytes.subarray(0, Math.min(end >= 0 ? end : bytes.length, textLimit));
  try {
    return cleanText(new TextDecoder("utf-8", { fatal: true }).decode(cut));
  } catch {
    return cleanText(decodeAs(cut, "windows-1252"));
  }
}

function wideText(bytes: Uint8Array, little: boolean) {
  const text = decodeAs(bytes.subarray(0, textLimit * 2), little ? "utf-16le" : "utf-16be");
  const end = text.indexOf("\0");
  return cleanText(end >= 0 ? text.slice(0, end) : text);
}

function commentText(bytes: Uint8Array, little: boolean) {
  const charset = plainText(bytes.subarray(0, 8)).toUpperCase();
  const body = bytes.subarray(8);
  if (charset === "UNICODE") return wideText(body, little);
  if (charset !== "JIS") return plainText(body);
  const text = decodeAs(body.subarray(0, textLimit), "shift_jis");
  const end = text.indexOf("\0");
  return cleanText(end >= 0 ? text.slice(0, end) : text);
}

function readValue(tiff: Uint8Array, view: DataView, little: boolean, directory: ExifDirectory, tag: number, entry: Entry): ExifValue {
  const { type, count, at } = entry;
  const size = typeSizes[type] * count;
  const bytes = tiff.subarray(at, at + size);
  const key = `${directory}:${tag.toString(16)}`;
  if (type === 2) return { text: plainText(bytes) };
  if (directory === "image" && windowsTexts.has(tag) && (type === 1 || type === 7)) return { text: wideText(bytes, true) };
  if (type === 7 && charsetTexts.has(key)) return { text: commentText(bytes, little) };
  if (type === 7 && versionTexts.has(key)) return { text: plainText(bytes) };
  if (count > listLimit) return { bytes: size };
  if (type === 5 || type === 10) {
    const read = numberReaders[type === 5 ? 4 : 9];
    return {
      ratios: Array.from({ length: count }, (_, index): Ratio => [read(view, at + index * 8, little), read(view, at + index * 8 + 4, little)]),
    };
  }
  const read = numberReaders[type];
  return { numbers: Array.from({ length: count }, (_, index) => read(view, at + index * typeSizes[type], little)) };
}

export function readExifTags(data: Uint8Array): ExifTag[] {
  const tiff = startsWith(data, 0, "Exif\0") ? data.subarray(6) : data;
  if (tiff.length < 8) return [];
  const little = startsWith(tiff, 0, "II");
  if ((!little && !startsWith(tiff, 0, "MM")) || u16(tiff, 2, little) !== 42) return [];
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  const imageAt = u32(tiff, 4, little);
  const image = readIfd(tiff, little, imageAt);
  const exifAt = readNumber(tiff, little, image.entries.get(0x8769));
  const exif = readIfd(tiff, little, exifAt);
  const gpsAt = readNumber(tiff, little, image.entries.get(0x8825));
  const interopAt = readNumber(tiff, little, exif.entries.get(0xa005));
  const directories: [ExifDirectory, number | undefined, Ifd][] = [
    ["image", imageAt, image],
    ["exif", exifAt, exif],
    ["gps", gpsAt, readIfd(tiff, little, gpsAt)],
    ["interop", interopAt, readIfd(tiff, little, interopAt)],
    ["thumbnail", image.next, readIfd(tiff, little, image.next)],
  ];
  const seen = new Set<number>();
  const tags: ExifTag[] = [];
  for (const [directory, offset, ifd] of directories) {
    if (offset === undefined || seen.has(offset)) continue;
    seen.add(offset);
    const skipped = pointerTags.get(directory);
    for (const [tag, entry] of ifd.entries) {
      if (!skipped?.has(tag)) tags.push({ directory, tag, value: readValue(tiff, view, little, directory, tag, entry) });
    }
  }
  return tags;
}

function orientationTiff(orientation: number) {
  const tiff = new Uint8Array(26);
  tiff.set([0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x00, 0x01]);
  tiff.set([0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation], 10);
  return tiff;
}

export function orientationSegment(orientation: number) {
  return concat([new Uint8Array([0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00]), orientationTiff(orientation)]);
}

function turned(exif: Exif | undefined) {
  return exif?.orientation !== undefined && exif.orientation !== 1 ? exif.orientation : undefined;
}

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array) {
  const chunk = new Uint8Array(data.length + 12);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  for (let index = 0; index < 4; index += 1) chunk[4 + index] = type.charCodeAt(index);
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  return chunk;
}

function webpChunk(type: string, data: Uint8Array) {
  const chunk = new Uint8Array(8 + data.length + (data.length % 2));
  for (let index = 0; index < 4; index += 1) chunk[index] = type.charCodeAt(index);
  new DataView(chunk.buffer).setUint32(4, data.length, true);
  chunk.set(data, 8);
  return chunk;
}

function entropyEnd(bytes: Uint8Array, from: number) {
  let at = from;
  while (at < bytes.length) {
    const marker = bytes.indexOf(0xff, at);
    if (marker < 0) return bytes.length;
    let code = marker + 1;
    while (code < bytes.length && bytes[code] === 0xff) code += 1;
    if (code >= bytes.length) return bytes.length;
    if (bytes[code] !== 0x00 && (bytes[code] < 0xd0 || bytes[code] > 0xd7)) return marker;
    at = code + 1;
  }
  return bytes.length;
}

function scanJpeg(bytes: Uint8Array) {
  const segments: Segment[] = [];
  let at = 2;
  while (at < bytes.length) {
    if (bytes[at] !== 0xff) {
      at = bytes.indexOf(0xff, at);
      if (at < 0) break;
    }
    const start = at;
    while (at < bytes.length && bytes[at] === 0xff) at += 1;
    if (at >= bytes.length) break;
    const marker = bytes[at];
    at += 1;
    if (marker === 0x00) continue;
    if (marker === 0xd9) {
      segments.push({ marker, start, end: at, payload: at });
      return { segments, end: at };
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      segments.push({ marker, start, end: at, payload: at });
      continue;
    }
    if (at + 2 > bytes.length) return undefined;
    const length = (bytes[at] << 8) | bytes[at + 1];
    if (length < 2 || at + length > bytes.length) return undefined;
    const end = marker === 0xda ? entropyEnd(bytes, at + length) : at + length;
    segments.push({ marker, start, end, payload: at + 2 });
    at = end;
  }
  return { segments, end: bytes.length };
}

function removableSegment(bytes: Uint8Array, segment: Segment) {
  if (segment.marker === 0xe1 || segment.marker === 0xed || segment.marker === 0xfe) return true;
  return segment.marker === 0xe2 && startsWith(bytes, segment.payload, "MPF\0");
}

function planJpeg(bytes: Uint8Array): Plan | undefined {
  const scan = scanJpeg(bytes);
  if (!scan) return undefined;
  const removed = new Set(scan.segments.filter((segment) => removableSegment(bytes, segment)));
  const exifSegment = scan.segments.find(
    (segment) => segment.marker === 0xe1 && startsWith(bytes, segment.payload, "Exif\0"),
  );
  const exif = exifSegment ? readExif(bytes.subarray(exifSegment.payload, exifSegment.end)) : undefined;
  return {
    exif,
    other: removed.size > (exifSegment ? 1 : 0) || hasData(bytes, scan.end),
    build() {
      const orientation = turned(exif);
      const parts: Uint8Array[] = [bytes.subarray(0, 2)];
      let at = 2;
      for (const segment of scan.segments) {
        if (segment.start > at) parts.push(bytes.subarray(at, segment.start));
        at = segment.end;
        if (!removed.has(segment)) parts.push(bytes.subarray(segment.start, segment.end));
        else if (segment === exifSegment && orientation) parts.push(orientationSegment(orientation));
      }
      if (scan.end > at) parts.push(bytes.subarray(at, scan.end));
      return concat(parts);
    },
  };
}

function scanPng(bytes: Uint8Array) {
  const chunks: Chunk[] = [];
  let at = 8;
  while (at < bytes.length) {
    if (at + 12 > bytes.length) return undefined;
    const size = u32(bytes, at, false);
    const type = fourCC(bytes, at + 4);
    const end = at + 12 + size;
    if (!/^[A-Za-z]{4}$/.test(type) || end > bytes.length) return undefined;
    chunks.push({ type, start: at, end, data: at + 8, size });
    at = end;
    if (type === "IEND") break;
  }
  return { chunks, end: at };
}

function planPng(bytes: Uint8Array): Plan | undefined {
  const scan = scanPng(bytes);
  if (!scan) return undefined;
  const removed = scan.chunks.filter((chunk) => pngMetadata.has(chunk.type));
  const exifChunk = removed.find((chunk) => chunk.type === "eXIf");
  const exif = exifChunk ? readExif(bytes.subarray(exifChunk.data, exifChunk.data + exifChunk.size)) : undefined;
  return {
    exif,
    other: removed.length > (exifChunk ? 1 : 0) || hasData(bytes, scan.end),
    build() {
      const orientation = turned(exif);
      const parts: Uint8Array[] = [bytes.subarray(0, 8)];
      for (const chunk of scan.chunks) {
        if (!pngMetadata.has(chunk.type)) parts.push(bytes.subarray(chunk.start, chunk.end));
        else if (chunk === exifChunk && orientation) parts.push(pngChunk("eXIf", orientationTiff(orientation)));
      }
      return concat(parts);
    },
  };
}

function scanWebp(bytes: Uint8Array) {
  const limit = Math.min(bytes.length, u32(bytes, 4, true) + 8);
  const chunks: Chunk[] = [];
  let at = 12;
  while (at < limit) {
    if (at + 8 > limit) return undefined;
    const size = u32(bytes, at + 4, true);
    const dataEnd = at + 8 + size;
    if (dataEnd > limit) return undefined;
    const end = Math.min(dataEnd + (size % 2), limit);
    chunks.push({ type: fourCC(bytes, at), start: at, end, data: at + 8, size });
    at = end;
  }
  return { chunks, end: limit };
}

function planWebp(bytes: Uint8Array): Plan | undefined {
  const scan = scanWebp(bytes);
  if (!scan) return undefined;
  const removed = scan.chunks.filter((chunk) => webpMetadata.has(chunk.type));
  const exifChunk = removed.find((chunk) => chunk.type === "EXIF");
  const exif = exifChunk ? readExif(bytes.subarray(exifChunk.data, exifChunk.data + exifChunk.size)) : undefined;
  return {
    exif,
    other: removed.length > (exifChunk ? 1 : 0) || hasData(bytes, scan.end),
    build() {
      const orientation = turned(exif);
      const parts: Uint8Array[] = [bytes.subarray(0, 12)];
      let at = 12;
      let flags = -1;
      for (const chunk of scan.chunks) {
        const part =
          chunk === exifChunk && orientation
            ? webpChunk("EXIF", orientationTiff(orientation))
            : webpMetadata.has(chunk.type)
              ? undefined
              : bytes.subarray(chunk.start, chunk.end);
        if (!part) continue;
        if (chunk.type === "VP8X" && chunk.size > 0 && flags < 0) flags = at + 8;
        parts.push(part);
        at += part.length;
      }
      const out = concat(parts);
      new DataView(out.buffer).setUint32(4, out.length - 8, true);
      if (flags >= 0) out[flags] = (out[flags] & ~0x0c) | (orientation ? 0x08 : 0);
      return out;
    },
  };
}

function readUint(bytes: Uint8Array, at: number, size: number, limit: number) {
  if (at + size > limit) throw new Error("Box cut short");
  if (size === 0) return 0;
  if (size === 2) return u16(bytes, at, false);
  if (size === 4) return u32(bytes, at, false);
  if (size === 8) return u32(bytes, at, false) * 0x100000000 + u32(bytes, at + 4, false);
  throw new Error("Unknown field size");
}

function readBoxes(bytes: Uint8Array, from: number, to: number) {
  const boxes: Box[] = [];
  let at = from;
  while (at + 8 <= to) {
    let size = u32(bytes, at, false);
    let data = at + 8;
    if (size === 1) {
      size = readUint(bytes, at + 8, 8, to);
      data = at + 16;
    } else if (size === 0) {
      size = to - at;
    }
    if (size < data - at || at + size > to) throw new Error("Box cut short");
    boxes.push({ type: fourCC(bytes, at + 4), data, end: at + size });
    at += size;
  }
  return boxes;
}

function readItemTypes(bytes: Uint8Array, iinf: Box) {
  const types = new Map<number, string>();
  const first = iinf.data + 4 + (bytes[iinf.data] === 0 ? 2 : 4);
  for (const entry of readBoxes(bytes, first, iinf.end)) {
    const version = bytes[entry.data];
    if (entry.type !== "infe" || version < 2) continue;
    const idSize = version === 2 ? 2 : 4;
    const id = readUint(bytes, entry.data + 4, idSize, entry.end);
    const typeAt = entry.data + 4 + idSize + 2;
    if (typeAt + 4 <= entry.end) types.set(id, fourCC(bytes, typeAt));
  }
  return types;
}

function readItemPlaces(bytes: Uint8Array, iloc: Box) {
  const places = new Map<number, Place>();
  const version = bytes[iloc.data];
  const wide = version === 2 ? 4 : 2;
  let at = iloc.data + 4;
  const field = (size: number) => {
    const value = readUint(bytes, at, size, iloc.end);
    at += size;
    return value;
  };
  const sizes = field(2);
  const offsetSize = sizes >> 12;
  const lengthSize = (sizes >> 8) & 15;
  const baseSize = (sizes >> 4) & 15;
  const indexSize = version === 1 || version === 2 ? sizes & 15 : 0;
  const count = field(wide);
  for (let item = 0; item < count; item += 1) {
    const id = field(wide);
    const method = version === 1 || version === 2 ? field(2) & 15 : 0;
    field(2);
    const base = field(baseSize);
    const extents: Extent[] = [];
    for (let left = field(2); left > 0; left -= 1) {
      field(indexSize);
      extents.push({ offset: base + field(offsetSize), length: field(lengthSize) });
    }
    places.set(id, { method, extents });
  }
  return places;
}

function itemData(bytes: Uint8Array, place: Place, idat: Box | undefined) {
  const area = place.method === 0 ? { data: 0, end: bytes.length } : place.method === 1 ? idat : undefined;
  if (!area) return undefined;
  return concat(
    place.extents.map(({ offset, length }) => {
      const start = area.data + offset;
      if (start + length > area.end) throw new Error("Item outside the file");
      return bytes.subarray(start, start + length);
    }),
  );
}

function heifItems(bytes: Uint8Array) {
  const meta = readBoxes(bytes, 0, bytes.length).find((box) => box.type === "meta");
  if (!meta) return undefined;
  const children = readBoxes(bytes, meta.data + 4, meta.end);
  const iinf = children.find((box) => box.type === "iinf");
  const iloc = children.find((box) => box.type === "iloc");
  if (!iinf || !iloc) return undefined;
  const types = readItemTypes(bytes, iinf);
  const places = readItemPlaces(bytes, iloc);
  const idat = children.find((box) => box.type === "idat");
  return {
    types: new Set(types.values()),
    data(type: string) {
      const id = [...types].find(([, itemType]) => itemType === type)?.[0];
      const place = id === undefined ? undefined : places.get(id);
      return place && itemData(bytes, place, idat);
    },
  };
}

function heifExif(data: Uint8Array | undefined) {
  return data && data.length >= 4 ? data.subarray(4 + u32(data, 0, false)) : undefined;
}

function planHeif(bytes: Uint8Array): Plan | undefined {
  const items = heifItems(bytes);
  if (!items) return undefined;
  const exif = heifExif(items.data("Exif"));
  return { exif: exif && readExif(exif), other: items.types.has("mime") };
}

function withTrailer(blocks: MetadataBlock[], bytes: Uint8Array, end: number): MetadataBlock[] {
  return hasData(bytes, end) ? [...blocks, { kind: "trailer", size: bytes.length - end }] : blocks;
}

function listJpeg(bytes: Uint8Array): Found | undefined {
  const scan = scanJpeg(bytes);
  if (!scan) return undefined;
  const blocks: MetadataBlock[] = [];
  let exif: Uint8Array | undefined;
  let xmp = 0;
  for (const segment of scan.segments) {
    if (!removableSegment(bytes, segment)) continue;
    const data = bytes.subarray(segment.payload, segment.end);
    if (segment.marker === 0xfe) blocks.push({ kind: "comment", text: plainText(data), size: data.length });
    else if (segment.marker !== 0xe1) blocks.push({ kind: segment.marker === 0xed ? "iptc" : "mpf", size: data.length });
    else if (!exif && startsWith(bytes, segment.payload, "Exif\0")) exif = data;
    else if (xmpPrefixes.some((prefix) => startsWith(bytes, segment.payload, prefix))) xmp += data.length;
    else blocks.push({ kind: "segment", size: data.length });
  }
  if (xmp > 0) blocks.unshift({ kind: "xmp", size: xmp });
  return { exif, blocks: withTrailer(blocks, bytes, scan.end) };
}

function pngText(type: string, data: Uint8Array): MetadataBlock {
  const end = data.indexOf(0);
  const key = cleanText(decodeAs(data.subarray(0, end >= 0 ? end : data.length), "latin1"));
  const rest = end >= 0 ? data.subarray(end + 1) : data.subarray(data.length);
  if (key === "XML:com.adobe.xmp") return { kind: "xmp", size: data.length };
  if (type === "tEXt") return { kind: "text", key, text: cleanText(decodeAs(rest.subarray(0, textLimit), "latin1")), size: data.length };
  const language = rest.indexOf(0, 2);
  const translated = language >= 0 ? rest.indexOf(0, language + 1) : -1;
  const readable = type === "iTXt" && rest[0] === 0 && translated >= 0;
  return { kind: "text", key, text: readable ? plainText(rest.subarray(translated + 1)) : "", size: data.length };
}

function pngTime(data: Uint8Array): MetadataBlock {
  if (data.length < 7) return { kind: "time" };
  const [month, day, hour, minute, second] = data.subarray(2, 7);
  const valid = month >= 1 && month <= 12 && day >= 1 && day <= 31 && hour < 24 && minute < 60 && second < 61;
  return { kind: "time", time: valid ? Date.UTC(u16(data, 0, false), month - 1, day, hour, minute, second) : undefined };
}

function listPng(bytes: Uint8Array): Found | undefined {
  const scan = scanPng(bytes);
  if (!scan) return undefined;
  const blocks: MetadataBlock[] = [];
  let exif: Uint8Array | undefined;
  for (const chunk of scan.chunks) {
    if (!pngMetadata.has(chunk.type)) continue;
    const data = bytes.subarray(chunk.data, chunk.data + chunk.size);
    if (chunk.type === "eXIf" && !exif) exif = data;
    else if (chunk.type === "eXIf") blocks.push({ kind: "segment", size: data.length });
    else blocks.push(chunk.type === "tIME" ? pngTime(data) : pngText(chunk.type, data));
  }
  return { exif, blocks: withTrailer(blocks, bytes, scan.end) };
}

function listWebp(bytes: Uint8Array): Found | undefined {
  const scan = scanWebp(bytes);
  if (!scan) return undefined;
  const blocks: MetadataBlock[] = [];
  let exif: Uint8Array | undefined;
  for (const chunk of scan.chunks) {
    if (!webpMetadata.has(chunk.type)) continue;
    const data = bytes.subarray(chunk.data, chunk.data + chunk.size);
    if (chunk.type === "EXIF" && !exif) exif = data;
    else blocks.push({ kind: chunk.type === "EXIF" ? "segment" : "xmp", size: data.length });
  }
  return { exif, blocks: withTrailer(blocks, bytes, scan.end) };
}

function listHeif(bytes: Uint8Array): Found | undefined {
  const items = heifItems(bytes);
  if (!items) return undefined;
  const blocks: MetadataBlock[] = items.types.has("mime") ? [{ kind: "xmp", size: items.data("mime")?.length ?? 0 }] : [];
  return { exif: heifExif(items.data("Exif")), blocks };
}

export function kindOf(bytes: Uint8Array): MetadataKind | undefined {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length >= 8 && pngSignature.every((value, index) => bytes[index] === value)) return "png";
  if (startsWith(bytes, 0, "RIFF") && startsWith(bytes, 8, "WEBP")) return "webp";
  if (isHeifHeader(bytes)) return "heif";
  return undefined;
}

const planners: Record<MetadataKind, (bytes: Uint8Array) => Plan | undefined> = {
  jpeg: planJpeg,
  png: planPng,
  webp: planWebp,
  heif: planHeif,
};

const listers: Record<MetadataKind, (bytes: Uint8Array) => Found | undefined> = {
  jpeg: listJpeg,
  png: listPng,
  webp: listWebp,
  heif: listHeif,
};

function planOf(kind: MetadataKind, bytes: Uint8Array) {
  try {
    return planners[kind](bytes);
  } catch {
    return undefined;
  }
}

export function inspectImage(bytes: Uint8Array): Report {
  const kind = kindOf(bytes);
  if (!kind) return { status: "unsupported" };
  const plan = planOf(kind, bytes);
  if (!plan) return { status: "broken" };
  return {
    status: "ready",
    kind,
    location: plan.exif?.location,
    takenAt: plan.exif?.takenAt,
    camera: plan.exif?.camera,
    software: plan.exif?.software,
    other: plan.other || plan.exif?.personal === true,
  };
}

export function isClean(report: Report) {
  return (
    report.status === "ready" &&
    !report.location &&
    report.takenAt === undefined &&
    !report.camera &&
    !report.software &&
    !report.other
  );
}

export function cleanImage(bytes: Uint8Array): Uint8Array<ArrayBuffer> | undefined {
  const kind = kindOf(bytes);
  if (!kind) return undefined;
  try {
    return planOf(kind, bytes)?.build?.();
  } catch {
    return undefined;
  }
}

export function readMetadata(bytes: Uint8Array): Metadata | undefined {
  const kind = kindOf(bytes);
  if (!kind) return undefined;
  try {
    const found = listers[kind](bytes);
    return found && { kind, tags: found.exif ? readExifTags(found.exif) : [], blocks: found.blocks };
  } catch {
    return undefined;
  }
}
