import { uniqueNames } from "~/lib/files";
import { mapLimit } from "~/lib/limit";

type Stamp = { time: number; day: number };
type Entry = { name: Uint8Array<ArrayBuffer>; crc: number; size: number; offset: number };

const table = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

export function crc32(data: Uint8Array, previous = 0) {
  let crc = ~previous;
  for (let index = 0; index < data.length; index += 1) crc = table[(crc ^ data[index]) & 0xff] ^ (crc >>> 8);
  return ~crc >>> 0;
}

async function blobCrc(blob: Blob) {
  const reader = blob.stream().getReader();
  let crc = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return crc;
    crc = crc32(value, crc);
  }
}

export function dosStamp(date: Date): Stamp {
  const year = Math.min(2107, Math.max(1980, date.getFullYear()));
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
    day: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

function writeFields(view: DataView, at: number, entry: Entry, stamp: Stamp) {
  view.setUint16(at, 20, true);
  view.setUint16(at + 2, 0x0800, true);
  view.setUint16(at + 6, stamp.time, true);
  view.setUint16(at + 8, stamp.day, true);
  view.setUint32(at + 10, entry.crc, true);
  view.setUint32(at + 14, entry.size, true);
  view.setUint32(at + 18, entry.size, true);
  view.setUint16(at + 22, entry.name.length, true);
}

function localHeader(entry: Entry, stamp: Stamp) {
  const bytes = new Uint8Array(30 + entry.name.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x04034b50, true);
  writeFields(view, 4, entry, stamp);
  bytes.set(entry.name, 30);
  return bytes;
}

function centralHeader(entry: Entry, stamp: Stamp) {
  const bytes = new Uint8Array(46 + entry.name.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x02014b50, true);
  view.setUint16(4, 20, true);
  writeFields(view, 6, entry, stamp);
  view.setUint32(42, entry.offset, true);
  bytes.set(entry.name, 46);
  return bytes;
}

function endRecord(count: number, size: number, offset: number) {
  const bytes = new Uint8Array(22);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, count, true);
  view.setUint16(10, count, true);
  view.setUint32(12, size, true);
  view.setUint32(16, offset, true);
  return bytes;
}

export function fitsInZip(sizes: number[]) {
  const total = sizes.reduce((sum, size) => sum + size, 0);
  return sizes.length < 0xffff && total + sizes.length * 1024 <= 0xffffffff;
}

export async function zipBlobs(files: { name: string; blob: Blob }[], date = new Date()) {
  if (!fitsInZip(files.map((file) => file.blob.size))) throw new RangeError("A ZIP without ZIP64 holds at most 4 GB");
  const stamp = dosStamp(date);
  const encoder = new TextEncoder();
  const names = uniqueNames(files.map((file) => file.name));
  const crcs = await mapLimit(files, 1, (file) => blobCrc(file.blob));
  const parts: BlobPart[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (const [index, file] of files.entries()) {
    const entry = { name: encoder.encode(names[index]), crc: crcs[index], size: file.blob.size, offset };
    const local = localHeader(entry, stamp);
    parts.push(local, file.blob);
    directory.push(centralHeader(entry, stamp));
    offset += local.length + entry.size;
  }
  const size = directory.reduce((sum, bytes) => sum + bytes.length, 0);
  return new Blob([...parts, ...directory, endRecord(files.length, size, offset)], { type: "application/zip" });
}
