import { inflateSync, Zip, ZipDeflate, ZipPassThrough } from "fflate";
import { littleEndianCtr } from "./aes";

export type Encryption = "none" | "zipcrypto" | "aes" | "unsupported";

export type ArchiveRecord = {
  name: string;
  directory: boolean;
  method: number;
  encryption: Encryption;
  aesStrength: number;
  aesVersion: number;
  crc: number;
  compressedSize: number;
  size: number;
  modified: number | null;
  dosTime: number;
  offset: number;
};

export type ArchiveProblem = "damaged" | "split";

export type EntryProblem = "password" | "method" | "encryption" | "damaged" | "size";

export class EntryError extends Error {
  readonly problem: EntryProblem;

  constructor(problem: EntryProblem) {
    super(problem);
    this.problem = problem;
  }
}

export type PackFile = { path: string; size: number; modified: number | null; store: boolean; read: () => Promise<Uint8Array> };
export type PackFolder = { path: string; modified: number | null };
export type PackProgress = { done: number; total: number; file: number };

const packChunk = 256 * 1024;

const maxEntrySize = 2 * 1024 ** 3;

const dosTable =
  "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\xad±‗¾¶§÷¸°¨·¹³²■\xa0";

const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}

const strictUtf8 = new TextDecoder("utf-8", { fatal: true });
const looseUtf8 = new TextDecoder("utf-8");
const saltLengths = [0, 8, 12, 16];
const keyLengths = [0, 16, 24, 32];

export function crc32(bytes: Uint8Array) {
  let crc = -1;
  for (let i = 0; i < bytes.length; i += 1) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ -1) >>> 0;
}

function u16(bytes: Uint8Array, offset: number) {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function u32(bytes: Uint8Array, offset: number) {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
}

function u64(bytes: Uint8Array, offset: number) {
  return u32(bytes, offset) + u32(bytes, offset + 4) * 2 ** 32;
}

async function bytesAt(blob: Blob, start: number, end: number) {
  return new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

export function decodeName(raw: Uint8Array, utf8: boolean) {
  let text: string;
  if (utf8) {
    text = looseUtf8.decode(raw);
  } else {
    try {
      text = strictUtf8.decode(raw);
    } catch {
      text = Array.from(raw, (byte) => (byte < 0x80 ? String.fromCharCode(byte) : dosTable[byte - 0x80])).join("");
    }
  }
  return text.normalize("NFC");
}

function dosMoment(date: number, time: number) {
  const month = (date >>> 5) & 15;
  const day = date & 31;
  const hours = time >>> 11;
  const minutes = (time >>> 5) & 63;
  const seconds = (time & 31) * 2;
  if (month < 1 || month > 12 || day < 1 || hours > 23 || minutes > 59 || seconds > 59) return null;
  return new Date(1980 + (date >>> 9), month - 1, day, hours, minutes, seconds).getTime();
}

function fileTime(bytes: Uint8Array, offset: number) {
  const ticks = u32(bytes, offset) + u32(bytes, offset + 4) * 2 ** 32;
  return ticks === 0 ? null : Math.round(ticks / 10_000) - 11_644_473_600_000;
}

function readRecord(directory: Uint8Array, at: number, shift: number) {
  const madeBy = u16(directory, at + 4);
  const flags = u16(directory, at + 8);
  let method = u16(directory, at + 10);
  const dosTime = u16(directory, at + 12);
  const crc = u32(directory, at + 16);
  let compressedSize = u32(directory, at + 20);
  let size = u32(directory, at + 24);
  const nameLength = u16(directory, at + 28);
  const extraLength = u16(directory, at + 30);
  const attributes = u32(directory, at + 38);
  let offset = u32(directory, at + 42);
  const rawName = directory.subarray(at + 46, at + 46 + nameLength);
  const extra = directory.subarray(at + 46 + nameLength, at + 46 + nameLength + extraLength);
  let name: string | null = null;
  let stamp: number | null = null;
  let ntfs: number | null = null;
  let aesVersion = 0;
  let aesStrength = 0;
  let aesMethod = -1;
  for (let cursor = 0; cursor + 4 <= extra.length; ) {
    const id = u16(extra, cursor);
    const field = extra.subarray(cursor + 4, cursor + 4 + u16(extra, cursor + 2));
    cursor += 4 + field.length;
    if (id === 0x0001) {
      let read = 0;
      if (size === 0xffffffff && read + 8 <= field.length) {
        size = u64(field, read);
        read += 8;
      }
      if (compressedSize === 0xffffffff && read + 8 <= field.length) {
        compressedSize = u64(field, read);
        read += 8;
      }
      if (offset === 0xffffffff && read + 8 <= field.length) offset = u64(field, read);
    } else if (id === 0x7075 && field.length > 5 && field[0] === 1 && u32(field, 1) === crc32(rawName)) {
      name = looseUtf8.decode(field.subarray(5)).normalize("NFC");
    } else if (id === 0x5455 && field.length >= 5 && field[0] & 1) {
      stamp = u32(field, 1) * 1000;
    } else if (id === 0x000a && field.length >= 32) {
      for (let tag = 4; tag + 4 <= field.length; tag += 4 + u16(field, tag + 2)) {
        if (u16(field, tag) === 1 && u16(field, tag + 2) >= 24 && tag + 12 <= field.length) ntfs = fileTime(field, tag + 4);
      }
    } else if (id === 0x9901 && field.length >= 7) {
      aesVersion = u16(field, 0);
      aesStrength = field[4];
      aesMethod = u16(field, 5);
    }
  }
  let encryption: Encryption = "none";
  if (flags & 1) {
    if (flags & 0x40) encryption = "unsupported";
    else if (method === 99) encryption = aesStrength >= 1 && aesStrength <= 3 && aesMethod >= 0 ? "aes" : "unsupported";
    else encryption = "zipcrypto";
  }
  if (encryption === "aes") method = aesMethod;
  const decoded = name ?? decodeName(rawName, (flags & 0x800) !== 0);
  const host = madeBy >>> 8;
  const unixMode = host === 3 || host === 19 ? attributes >>> 16 : 0;
  const empty = size === 0 && compressedSize === 0;
  const isDirectory =
    /[/\\]$/.test(decoded) || (empty && ((attributes & 0x10) !== 0 || (unixMode & 0xf000) === 0x4000));
  const record: ArchiveRecord = {
    name: decoded,
    directory: isDirectory,
    method,
    encryption,
    aesStrength,
    aesVersion,
    crc,
    compressedSize,
    size,
    modified: stamp ?? ntfs ?? dosMoment(u16(directory, at + 14), dosTime),
    dosTime,
    offset: offset + shift,
  };
  return { record, next: at + 46 + nameLength + extraLength + u16(directory, at + 32) };
}

async function zip64End(blob: Blob, declared: number, locator: number) {
  for (const offset of [declared, locator - 56]) {
    if (offset < 0 || offset + 56 > blob.size) continue;
    const bytes = await bytesAt(blob, offset, offset + 56);
    if (u32(bytes, 0) === 0x06064b50) return { bytes, offset };
  }
  return null;
}

export async function readArchive(blob: Blob): Promise<{ records: ArchiveRecord[] } | { problem: ArchiveProblem }> {
  if (blob.size < 22) return { problem: "damaged" };
  const tailStart = Math.max(0, blob.size - 0xffff - 42);
  const tail = await bytesAt(blob, tailStart, blob.size);
  let end = -1;
  for (let i = tail.length - 22; i >= 0; i -= 1) {
    if (tail[i] === 0x50 && u32(tail, i) === 0x06054b50 && i + 22 + u16(tail, i + 20) <= tail.length) {
      end = i;
      break;
    }
  }
  if (end < 0) return { problem: "damaged" };
  let disk = u16(tail, end + 4);
  let directoryDisk = u16(tail, end + 6);
  let count = u16(tail, end + 10);
  let directorySize = u32(tail, end + 12);
  let directoryOffset = u32(tail, end + 16);
  let directoryEnd = tailStart + end;
  if (end >= 20 && u32(tail, end - 20) === 0x07064b50) {
    if (u32(tail, end - 4) > 1) return { problem: "split" };
    const record = await zip64End(blob, u64(tail, end - 12), tailStart + end - 20);
    if (!record) return { problem: "damaged" };
    disk = u32(record.bytes, 16);
    directoryDisk = u32(record.bytes, 20);
    count = u64(record.bytes, 32);
    directorySize = u64(record.bytes, 40);
    directoryOffset = u64(record.bytes, 48);
    directoryEnd = record.offset;
  }
  if (disk !== 0 || directoryDisk !== 0) return { problem: "split" };
  if (count === 0) return { records: [] };
  let start = directoryOffset;
  let directory = await bytesAt(blob, start, start + directorySize);
  if (directory.length < 46 || u32(directory, 0) !== 0x02014b50) {
    start = directoryEnd - directorySize;
    if (start <= directoryOffset) return { problem: "damaged" };
    directory = await bytesAt(blob, start, directoryEnd);
  }
  const shift = start - directoryOffset;
  const records: ArchiveRecord[] = [];
  for (let at = 0, index = 0; index < count; index += 1) {
    if (at + 46 > directory.length || u32(directory, at) !== 0x02014b50) return { problem: "damaged" };
    const { record, next } = readRecord(directory, at, shift);
    if (next > directory.length) return { problem: "damaged" };
    records.push(record);
    at = next;
  }
  return { records };
}

function passwordForms(password: string) {
  const forms: Uint8Array<ArrayBuffer>[] = [new TextEncoder().encode(password)];
  const codes = Array.from(password, (char) => char.codePointAt(0) ?? 0);
  if (codes.every((code) => code < 0x80)) return forms;
  if (codes.every((code) => code < 0x100)) forms.push(Uint8Array.from(codes));
  const dos = Array.from(password, (char) => {
    const code = char.charCodeAt(0);
    if (code < 0x80) return code;
    const index = dosTable.indexOf(char);
    return index < 0 ? -1 : 0x80 + index;
  });
  if (!dos.includes(-1)) forms.push(Uint8Array.from(dos));
  return forms;
}

function zipCrypto(password: Uint8Array) {
  let k0 = 0x12345678;
  let k1 = 0x23456789;
  let k2 = 0x34567890;
  for (const byte of password) {
    k0 = crcTable[(k0 ^ byte) & 0xff] ^ (k0 >>> 8);
    k1 = (Math.imul(k1 + (k0 & 0xff), 134775813) + 1) | 0;
    k2 = crcTable[(k2 ^ (k1 >>> 24)) & 0xff] ^ (k2 >>> 8);
  }
  return (data: Uint8Array) => {
    let a = k0;
    let b = k1;
    let c = k2;
    const output = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i += 1) {
      const temp = (c | 2) & 0xffff;
      const plain = data[i] ^ ((Math.imul(temp, temp ^ 1) >>> 8) & 0xff);
      output[i] = plain;
      a = crcTable[(a ^ plain) & 0xff] ^ (a >>> 8);
      b = (Math.imul(b + (a & 0xff), 134775813) + 1) | 0;
      c = crcTable[(c ^ (b >>> 24)) & 0xff] ^ (c >>> 8);
    }
    k0 = a;
    k1 = b;
    k2 = c;
    return output;
  };
}

async function aesDecrypt(record: ArchiveRecord, raw: Uint8Array<ArrayBuffer>, forms: Uint8Array<ArrayBuffer>[]) {
  const saltLength = saltLengths[record.aesStrength];
  const keyLength = keyLengths[record.aesStrength];
  const dataEnd = raw.length - 10;
  if (dataEnd < saltLength + 2) throw new EntryError("damaged");
  const salt = raw.subarray(0, saltLength);
  const encrypted = raw.subarray(saltLength + 2, dataEnd);
  for (const form of forms) {
    const base = await crypto.subtle.importKey("raw", form, "PBKDF2", false, ["deriveBits"]);
    const derived = new Uint8Array(
      await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 1000, hash: "SHA-1" }, base, (keyLength * 2 + 2) * 8),
    );
    if (derived[keyLength * 2] !== raw[saltLength] || derived[keyLength * 2 + 1] !== raw[saltLength + 1]) continue;
    const macKey = await crypto.subtle.importKey("raw", derived.subarray(keyLength, keyLength * 2), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", macKey, encrypted));
    for (let i = 0; i < 10; i += 1) if (mac[i] !== raw[dataEnd + i]) throw new EntryError("damaged");
    return littleEndianCtr(derived.subarray(0, keyLength), encrypted);
  }
  throw new EntryError("password");
}

function expand(record: ArchiveRecord, data: Uint8Array<ArrayBuffer>, problem: EntryProblem, checkCrc = true) {
  let output: Uint8Array<ArrayBuffer>;
  try {
    output = record.method === 0 ? data : inflateSync(data, { out: new Uint8Array(record.size) });
  } catch (error) {
    throw new EntryError(error instanceof RangeError ? "size" : problem);
  }
  if (output.length !== record.size || (checkCrc && crc32(output) !== record.crc)) throw new EntryError(problem);
  return output;
}

export function readableProblem(record: ArchiveRecord): EntryProblem | null {
  if (record.encryption === "unsupported") return "encryption";
  if (record.method !== 0 && record.method !== 8) return "method";
  if (record.size > maxEntrySize || record.compressedSize > maxEntrySize) return "size";
  return null;
}

export async function extractRecord(blob: Blob, record: ArchiveRecord, password = "") {
  const problem = readableProblem(record);
  if (problem) throw new EntryError(problem);
  if (record.encryption !== "none" && !password) throw new EntryError("password");
  const header = await bytesAt(blob, record.offset, record.offset + 30);
  if (header.length < 30 || u32(header, 0) !== 0x04034b50) throw new EntryError("damaged");
  const start = record.offset + 30 + u16(header, 26) + u16(header, 28);
  const raw = await bytesAt(blob, start, start + record.compressedSize);
  if (raw.length < record.compressedSize) throw new EntryError("damaged");
  if (record.encryption === "none") return expand(record, raw, "damaged");
  const forms = passwordForms(password);
  if (record.encryption === "aes") return expand(record, await aesDecrypt(record, raw, forms), "damaged", record.aesVersion !== 2);
  if (raw.length < 12) throw new EntryError("damaged");
  for (const form of forms) {
    const decrypt = zipCrypto(form);
    const check = decrypt(raw.subarray(0, 12))[11];
    if (check !== record.crc >>> 24 && check !== record.dosTime >>> 8) continue;
    try {
      return expand(record, decrypt(raw.subarray(12)), "password");
    } catch (error) {
      if (!(error instanceof EntryError) || error.problem !== "password") throw error;
    }
  }
  throw new EntryError("password");
}

function zipMoment(modified: number | null) {
  const date = new Date(modified ?? Date.now());
  if (Number.isNaN(date.getTime()) || date.getFullYear() < 1980) return new Date(1980, 0, 1);
  if (date.getFullYear() > 2099) return new Date(2099, 11, 31, 23, 59, 58);
  return date;
}

function timeField(modified: number | null) {
  if (modified === null) return undefined;
  const seconds = Math.floor(modified / 1000);
  if (seconds < 0 || seconds > 0xffffffff) return undefined;
  const field = new Uint8Array(5);
  field[0] = 1;
  new DataView(field.buffer).setUint32(1, seconds, true);
  return { 0x5455: field };
}

export async function packArchive(
  files: PackFile[],
  folders: PackFolder[],
  { onProgress, pause }: { onProgress?: (progress: PackProgress) => void; pause?: () => Promise<void> } = {},
) {
  const empty = async () => new Uint8Array(0);
  const items = [
    ...folders.map((folder) => ({ key: `${folder.path}/`, read: empty, modified: folder.modified, store: true, folder: true })),
    ...files.map((file) => ({ key: file.path, read: file.read, modified: file.modified, store: file.store, folder: false })),
  ].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const total = files.reduce((sum, file) => sum + file.size, 0);
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const failed: string[] = [];
  let failure: Error | null = null;
  const zip = new Zip((error, chunk) => {
    if (error) failure = error;
    else parts.push(chunk.slice());
  });
  let done = 0;
  let file = 0;
  for (const item of items) {
    if (!item.folder) file += 1;
    let data: Uint8Array;
    try {
      data = await item.read();
    } catch {
      failed.push(item.key);
      continue;
    }
    const entry = item.store ? new ZipPassThrough(item.key) : new ZipDeflate(item.key, { level: 6 });
    entry.mtime = zipMoment(item.modified);
    entry.attrs = item.folder ? 0x10 : 0;
    entry.extra = timeField(item.modified);
    zip.add(entry);
    let at = 0;
    do {
      const end = Math.min(at + packChunk, data.length);
      entry.push(data.subarray(at, end), end === data.length);
      done += end - at;
      at = end;
      onProgress?.({ done, total, file });
      await pause?.();
    } while (at < data.length);
    if (failure) throw failure;
  }
  zip.end();
  if (failure) throw failure;
  return { blob: new Blob(parts, { type: "application/zip" }), failed };
}
