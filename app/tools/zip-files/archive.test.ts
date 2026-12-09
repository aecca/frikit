import { deflateSync, strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { crc32, decodeName, EntryError, extractRecord, packArchive, readableProblem, readArchive, type ArchiveRecord } from "./archive";

const fixtures = {
  aes256: [
    "UEsDBBQACQBjAMpTsU4AAAAAAAAAAAAAAAAIACsAbm90YS50eHR1eAsAAQT1AQAABAAAAAABmQcAAQBBRQMIAFVUDQAHjNPe",
    "XIzT3lwsahZrUBpRIJhedgY+WGo3m5iZ1AptnX0D35aiNrzAwS1GvnXs4nXanr8xjmE75t9DOqf1IRynm4AUqMv35y1l0Xmr",
    "vGrUrBT6UEsHCEDaGU5FAAAAJwAAAFBLAwQUAAAAAADKU7FOAAAAAAAAAAAAAAAACAAgAGNhcnBldGEvdXgLAAEE9QEAAAQA",
    "AAAAVVQNAAeM095cjNPeXCxqFmtQSwMEFAAJAGMAylOxTgAAAAAAAAAAAAAAABEAKwBjYXJwZXRhL2xhcmdvLnR4dHV4CwAB",
    "BPUBAAAEAAAAAAGZBwABAEFFAwgAVVQNAAeM095cjNPeXCxqFmunkmkJn/5iID9DWZPBKio5UxsgM0amPqLj0CPYOBMSvQvj",
    "J+N1z9oeT8UQZ5JmD1G1adOfgIuhI2V2/VxhcXKqttO7f/BNGOXFWUr2fb2TQ6G1R/3IDQW+uxq7fprKfXYm7dWkD8Q5s4Ra",
    "sjPrq1IbHT7PmwKUo97OVPVB1fSYYZq/1gzJ2R1bP6QJYbquP7KaLuDgxkkStGG7GtafSpKmiOp6sP0gO4PseXl5FsT1xkFn",
    "BOEHb8ETS/nB79s9xbIB6pg/BdYgtGj2ZnIAtFBLBwhFBQpSzgAAAPgHAABQSwMEFAAAAAAAylOxTgAAAAAAAAAAAAAAAAYA",
    "IAB2YWNpYS91eAsAAQT1AQAABAAAAABVVA0AB4zT3lyM095cLGoWa1BLAQIUAxQACQBjAMpTsU5A2hlORQAAACcAAAAIACMA",
    "AAAAAAAAAACkgQAAAABub3RhLnR4dHV4CwABBPUBAAAEAAAAAAGZBwABAEFFAwgAVVQFAAGM095cUEsBAhQDFAAAAAAAylOx",
    "TgAAAAAAAAAAAAAAAAgAGAAAAAAAAAAAAO1BpgAAAGNhcnBldGEvdXgLAAEE9QEAAAQAAAAAVVQFAAGM095cUEsBAhQDFAAJ",
    "AGMAylOxTkUFClLOAAAA+AcAABEAIwAAAAAAAAAAAKSB7AAAAGNhcnBldGEvbGFyZ28udHh0dXgLAAEE9QEAAAQAAAAAAZkH",
    "AAEAQUUDCABVVAUAAYzT3lxQSwECFAMUAAAAAADKU7FOAAAAAAAAAAAAAAAABgAYAAAAAAAAAAAA7UEkAgAAdmFjaWEvdXgL",
    "AAEE9QEAAAQAAAAAVVQFAAGM095cUEsFBgAAAAAEAAQAVQEAAGgCAAAAAA==",
  ].join(""),
  aes128: [
    "UEsDBBQACQBjAMpTsU4AAAAAAAAAAAAAAAAIACsAbm90YS50eHR1eAsAAQT1AQAABAAAAAABmQcAAQBBRQEIAFVUDQAHjNPe",
    "XIzT3lwsahZrT5+yxbLaAI7HW3mHIP6Dfs71JihDqjGvpjYmceDJ2jXyqCJkXRbdisE7LXkoc4T35rn1u4zNLFL0194wVFBL",
    "BwhA2hlOPQAAACcAAABQSwECFAMUAAkAYwDKU7FOQNoZTj0AAAAnAAAACAAjAAAAAAAAAAAApIEAAAAAbm90YS50eHR1eAsA",
    "AQT1AQAABAAAAAABmQcAAQBBRQEIAFVUBQABjNPeXFBLBQYAAAAAAQABAFkAAACeAAAAAAA=",
  ].join(""),
  aesAccent: [
    "UEsDBBQACQBjAMpTsU4AAAAAAAAAAAAAAAAIACsAbm90YS50eHR1eAsAAQT1AQAABAAAAAABmQcAAQBBRQMIAFVUDQAHjNPe",
    "XIzT3lwsahZrZ0zxq7oYFRBSVkaa048vNarkohPbOLjcSmXY1JR1l+gBDwGUQJ/cTbwS9vZHrjITjFPAq+4TcIafQ59GBHtC",
    "9z0vjVljUEsHCEDaGU5FAAAAJwAAAFBLAQIUAxQACQBjAMpTsU5A2hlORQAAACcAAAAIACMAAAAAAAAAAACkgQAAAABub3Rh",
    "LnR4dHV4CwABBPUBAAAEAAAAAAGZBwABAEFFAwgAVVQFAAGM095cUEsFBgAAAAABAAEAWQAAAKYAAAAAAA==",
  ].join(""),
  zipCryptoInfo: [
    "UEsDBAoACQAAAMpTsU5A2hlOMwAAACcAAAAIABwAbm90YS50eHRVVAkAA4zT3lyM095cdXgLAAEE9QEAAAQAAAAA0Av4mU7k",
    "pBfpcrFOtAUz1KiXobl3z0w6tloXICCCVOP3mzI0m4MBlY33FrNsLbyWktUgUEsHCEDaGU4zAAAAJwAAAFBLAwQKAAAAAADK",
    "U7FOAAAAAAAAAAAAAAAACAAcAGNhcnBldGEvVVQJAAOM095cjNPeXHV4CwABBPUBAAAEAAAAAFBLAwQUAAkACADKU7FORQUK",
    "Ur4AAAD4BwAAEQAcAGNhcnBldGEvbGFyZ28udHh0VVQJAAOM095cjNPeXHV4CwABBPUBAAAEAAAAAFakOBp3Adb6BOxui2kz",
    "E45h4ASnnWLT2EyMM96ca+hEODjztY1Jgz754HgdKXLTKf6/x2QrrM0WuxaBcM0fiO1c2vKGGKNUvjzecAWaKawZsKSEzrZl",
    "NJQ6r13FuXuO0vR/nrb45WGOs4YgR2JGt6GIDarTWhfKvU37YFKoNWyMQ1jNW3cj+gJIUx+uN0n6/oe03qo5Ur2f8jaUA51E",
    "8mev9ZJMJdX3WFDhvJCzM9xAQlyPykK15QpzZejbKxxQSwcIRQUKUr4AAAD4BwAAUEsDBAoAAAAAAMpTsU4AAAAAAAAAAAAA",
    "AAAGABwAdmFjaWEvVVQJAAOM095cjNPeXHV4CwABBPUBAAAEAAAAAFBLAQIeAwoACQAAAMpTsU5A2hlOMwAAACcAAAAIABgA",
    "AAAAAAEAAACkgQAAAABub3RhLnR4dFVUBQADjNPeXHV4CwABBPUBAAAEAAAAAFBLAQIeAwoAAAAAAMpTsU4AAAAAAAAAAAAA",
    "AAAIABgAAAAAAAAAEADtQYUAAABjYXJwZXRhL1VUBQADjNPeXHV4CwABBPUBAAAEAAAAAFBLAQIeAxQACQAIAMpTsU5FBQpS",
    "vgAAAPgHAAARABgAAAAAAAEAAACkgccAAABjYXJwZXRhL2xhcmdvLnR4dFVUBQADjNPeXHV4CwABBPUBAAAEAAAAAFBLAQIe",
    "AwoAAAAAAMpTsU4AAAAAAAAAAAAAAAAGABgAAAAAAAAAEADtQeABAAB2YWNpYS9VVAUAA4zT3lx1eAsAAQT1AQAABAAAAABQ",
    "SwUGAAAAAAQABAA/AQAAIAIAAAAA",
  ].join(""),
  zipCryptoBsd: [
    "UEsDBBQACQAIAMpTsU4AAAAAAAAAAAAAAAAIACAAbm90YS50eHR1eAsAAQT1AQAABAAAAABVVA0AB4zT3lyM095cLGoWa1ES",
    "nYErSSCIrTwJNCXCACjnDcztBDxbcvuTEIVI9IvCqJnngxeSu2cLO8mx9/ZATznWwZd0UEsHCEDaGU41AAAAJwAAAFBLAQIU",
    "AxQACQAIAMpTsU5A2hlONQAAACcAAAAIABgAAAAAAAAAAACkgQAAAABub3RhLnR4dHV4CwABBPUBAAAEAAAAAFVUBQABjNPe",
    "XFBLBQYAAAAAAQABAE4AAACLAAAAAAA=",
  ].join(""),
};

const bytesOf = (base64: string) => Uint8Array.from(Buffer.from(base64, "base64"));
const ascii = (value: string) => Uint8Array.from(value, (char) => char.charCodeAt(0));
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const nota = "Hola, contraseña secreta.\nLínea dos.\n";

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function le64(value: number) {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, BigInt(value), true);
  return [...bytes];
}

type Raw = {
  name: string | Uint8Array;
  data?: Uint8Array;
  size?: number;
  crc?: number;
  method?: number;
  flags?: number;
  time?: number;
  date?: number;
  extra?: number[];
  attributes?: number;
};

function rawZip(items: Raw[], options: { prefix?: number; zip64?: boolean; disk?: number } = {}) {
  const out: number[] = [];
  const w16 = (value: number) => out.push(value & 0xff, (value >>> 8) & 0xff);
  const w32 = (value: number) => out.push(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff);
  const put = (bytes: ArrayLike<number>) => {
    for (let i = 0; i < bytes.length; i += 1) out.push(bytes[i]);
  };
  const wide = options.zip64 === true;
  const offsets: number[] = [];
  const named = items.map((item) => {
    const data = item.data ?? new Uint8Array(0);
    return { ...item, data, raw: typeof item.name === "string" ? strToU8(item.name) : item.name, crc: item.crc ?? crc32(data), size: item.size ?? data.length };
  });
  for (const item of named) {
    offsets.push(out.length);
    w32(0x04034b50);
    w16(20);
    w16(item.flags ?? 0);
    w16(item.method ?? 0);
    w16(item.time ?? 0x5000);
    w16(item.date ?? 0x4eb1);
    w32(item.crc);
    w32(item.data.length);
    w32(item.size);
    w16(item.raw.length);
    w16(0);
    put(item.raw);
    put(item.data);
  }
  const directoryOffset = out.length;
  named.forEach((item, index) => {
    const extra = [...(item.extra ?? []), ...(wide ? [1, 0, 24, 0, ...le64(item.size), ...le64(item.data.length), ...le64(offsets[index])] : [])];
    w32(0x02014b50);
    w16(20);
    w16(20);
    w16(item.flags ?? 0);
    w16(item.method ?? 0);
    w16(item.time ?? 0x5000);
    w16(item.date ?? 0x4eb1);
    w32(item.crc);
    w32(wide ? 0xffffffff : item.data.length);
    w32(wide ? 0xffffffff : item.size);
    w16(item.raw.length);
    w16(extra.length);
    w16(0);
    w16(0);
    w16(0);
    w32(item.attributes ?? 0);
    w32(wide ? 0xffffffff : offsets[index]);
    put(item.raw);
    put(extra);
  });
  const directorySize = out.length - directoryOffset;
  if (wide) {
    const record = out.length;
    w32(0x06064b50);
    put(le64(44));
    w16(45);
    w16(45);
    w32(0);
    w32(0);
    put(le64(named.length));
    put(le64(named.length));
    put(le64(directorySize));
    put(le64(directoryOffset));
    w32(0x07064b50);
    w32(0);
    put(le64(record));
    w32(1);
  }
  w32(0x06054b50);
  w16(options.disk ?? 0);
  w16(options.disk ?? 0);
  w16(wide ? 0xffff : named.length);
  w16(wide ? 0xffff : named.length);
  w32(wide ? 0xffffffff : directorySize);
  w32(wide ? 0xffffffff : directoryOffset);
  w16(0);
  const prefix = options.prefix ?? 0;
  const result = new Uint8Array(prefix + out.length).fill(0x4d);
  result.set(out, prefix);
  return result;
}

function seal(password: Uint8Array, plain: Uint8Array, check: number) {
  const keys = [0x12345678, 0x23456789, 0x34567890];
  const update = (byte: number) => {
    keys[0] = (crcTable[(keys[0] ^ byte) & 0xff] ^ (keys[0] >>> 8)) >>> 0;
    keys[1] = (Math.imul((keys[1] + (keys[0] & 0xff)) >>> 0, 134775813) + 1) >>> 0;
    keys[2] = (crcTable[(keys[2] ^ (keys[1] >>> 24)) & 0xff] ^ (keys[2] >>> 8)) >>> 0;
  };
  for (const byte of password) update(byte);
  return Uint8Array.from([3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, check, ...plain], (byte) => {
    const temp = (keys[2] | 2) & 0xffff;
    const sealed = byte ^ ((Math.imul(temp, temp ^ 1) >>> 8) & 0xff);
    update(byte);
    return sealed;
  });
}

function patchCentral(bytes: Uint8Array, change: (view: DataView, at: number, extra: number) => void) {
  const copy = bytes.slice();
  const view = new DataView(copy.buffer);
  for (let at = 0; at + 46 <= copy.length; at += 1) {
    if (view.getUint32(at, true) === 0x02014b50) change(view, at, at + 46 + view.getUint16(at + 28, true));
  }
  return copy;
}

async function open(bytes: Uint8Array<ArrayBuffer>) {
  const read = await readArchive(new Blob([bytes]));
  if ("problem" in read) throw new Error(read.problem);
  return read.records;
}

async function problemOf(task: Promise<unknown>) {
  try {
    await task;
    return null;
  } catch (error) {
    return error instanceof EntryError ? error.problem : String(error);
  }
}

function find(records: ArchiveRecord[], name: string) {
  const record = records.find((item) => item.name === name);
  if (!record) throw new Error(`missing ${name}`);
  return record;
}

describe("readArchive and extractRecord", () => {
  it("reads folders, sizes and exact dates from a bsdtar AES-256 archive", async () => {
    const records = await open(bytesOf(fixtures.aes256));
    expect(records.map((record) => [record.name, record.directory, record.encryption])).toEqual([
      ["nota.txt", false, "aes"],
      ["carpeta/", true, "none"],
      ["carpeta/largo.txt", false, "aes"],
      ["vacia/", true, "none"],
    ]);
    expect(records[0]).toMatchObject({ method: 8, aesStrength: 3, aesVersion: 1, size: 39, modified: 1_558_107_020_000 });
  });

  it("decrypts WinZip AES-256 and AES-128 entries", async () => {
    const bytes = bytesOf(fixtures.aes256);
    const blob = new Blob([bytes]);
    const records = await open(bytes);
    expect(text(await extractRecord(blob, find(records, "nota.txt"), "clave123"))).toBe(nota);
    const long = text(await extractRecord(blob, find(records, "carpeta/largo.txt"), "clave123"));
    expect(long).toHaveLength(2040 - 60);
    expect(long.startsWith("Fila 000: el zorro marrón salta.\nFila 001")).toBe(true);
    const small = bytesOf(fixtures.aes128);
    const [record] = await open(small);
    expect(record.aesStrength).toBe(1);
    expect(text(await extractRecord(new Blob([small]), record, "clave123"))).toBe(nota);
  });

  it("asks again when the password is missing or wrong", async () => {
    const bytes = bytesOf(fixtures.aes256);
    const record = find(await open(bytes), "nota.txt");
    expect(await problemOf(extractRecord(new Blob([bytes]), record, "clave124"))).toBe("password");
    expect(await problemOf(extractRecord(new Blob([bytes]), record))).toBe("password");
  });

  it("accepts non-ASCII passwords", async () => {
    const bytes = bytesOf(fixtures.aesAccent);
    const [record] = await open(bytes);
    expect(text(await extractRecord(new Blob([bytes]), record, "contraseña"))).toBe(nota);
    expect(await problemOf(extractRecord(new Blob([bytes]), record, "contrasena"))).toBe("password");
  });

  it("skips the CRC of AE-2 entries and refuses tampered data", async () => {
    const original = bytesOf(fixtures.aes128);
    const version2 = patchCentral(original, (view, at, extra) => {
      view.setUint32(at + 16, 0, true);
      const end = extra + view.getUint16(at + 30, true);
      for (let field = extra; field + 4 <= end; field += 4 + view.getUint16(field + 2, true)) {
        if (view.getUint16(field, true) === 0x9901) view.setUint16(field + 4, 2, true);
      }
    });
    const [record] = await open(version2);
    expect(record).toMatchObject({ aesVersion: 2, crc: 0 });
    expect(text(await extractRecord(new Blob([version2]), record, "clave123"))).toBe(nota);
    const tampered = original.slice();
    const view = new DataView(tampered.buffer);
    tampered[30 + view.getUint16(26, true) + view.getUint16(28, true) + 10] ^= 1;
    expect(await problemOf(extractRecord(new Blob([tampered]), record, "clave123"))).toBe("damaged");
  });

  it("decrypts ZipCrypto from Info-ZIP and bsdtar, stored and deflated", async () => {
    const info = bytesOf(fixtures.zipCryptoInfo);
    const records = await open(info);
    expect(records.map((record) => [record.name, record.method, record.encryption])).toEqual([
      ["nota.txt", 0, "zipcrypto"],
      ["carpeta/", 0, "none"],
      ["carpeta/largo.txt", 8, "zipcrypto"],
      ["vacia/", 0, "none"],
    ]);
    expect(text(await extractRecord(new Blob([info]), records[0], "clave123"))).toBe(nota);
    expect(await extractRecord(new Blob([info]), records[2], "clave123")).toHaveLength(2040);
    expect(await problemOf(extractRecord(new Blob([info]), records[0], "clave12"))).toBe("password");
    const bsd = bytesOf(fixtures.zipCryptoBsd);
    const [record] = await open(bsd);
    expect(record).toMatchObject({ method: 8, encryption: "zipcrypto" });
    expect(text(await extractRecord(new Blob([bsd]), record, "clave123"))).toBe(nota);
  });

  it("checks ZipCrypto against the CRC without a data descriptor and tries Windows encodings", async () => {
    const plain = strToU8("Informe de abril");
    const crc = crc32(plain);
    const latin = rawZip([{ name: "a.txt", data: seal(Uint8Array.from([0x73, 0x65, 0xf1, 0x61, 0x6c]), plain, crc >>> 24), size: plain.length, crc, flags: 1 }]);
    const [record] = await open(latin);
    expect(text(await extractRecord(new Blob([latin]), record, "señal"))).toBe("Informe de abril");
    expect(await problemOf(extractRecord(new Blob([latin]), record, "senal"))).toBe("password");
    const dos = rawZip([{ name: "b.txt", data: seal(Uint8Array.from([0x73, 0x65, 0xa4, 0x61, 0x6c]), plain, crc >>> 24), size: plain.length, crc, flags: 1 }]);
    const [other] = await open(dos);
    expect(text(await extractRecord(new Blob([dos]), other, "señal"))).toBe("Informe de abril");
  });

  it("decodes old Windows names, UTF-8 names and Unicode path fields", async () => {
    const oldName = ascii("viejo.txt");
    const unicode = (crc: number) => {
      const name = strToU8("Señal vieja.txt");
      return [0x75, 0x70, name.length + 5, 0, 1, crc & 0xff, (crc >>> 8) & 0xff, (crc >>> 16) & 0xff, crc >>> 24, ...name];
    };
    const records = await open(
      rawZip([
        { name: Uint8Array.from([0x41, 0xa4, 0x6f, ...ascii(" 2026/Se"), 0xa4, ...ascii("al.txt")]) },
        { name: Uint8Array.from([...ascii("Informe P"), 0xa3, ...ascii("blico "), 0xe0, ...ascii("SCAR.txt")]) },
        { name: strToU8("Canción.txt") },
        { name: "Niño.txt", flags: 0x800 },
        { name: oldName, extra: unicode(crc32(oldName)) },
        { name: ascii("otro.txt"), extra: unicode(1) },
      ]),
    );
    expect(records.map((record) => record.name)).toEqual([
      "Año 2026/Señal.txt",
      "Informe Público ÓSCAR.txt",
      "Canción.txt",
      "Niño.txt",
      "Señal vieja.txt",
      "otro.txt",
    ]);
    expect(decodeName(strToU8("Código.txt"), true)).toBe("Código.txt");
  });

  it("takes dates from the extended, NTFS and DOS fields", async () => {
    const ntfs = Date.UTC(2020, 0, 2, 3, 4, 5);
    const ticks = le64((ntfs + 11_644_473_600_000) * 10_000);
    const records = await open(
      rawZip([
        { name: "ut.txt", extra: [0x55, 0x54, 5, 0, 1, ...le64(1_558_107_020).slice(0, 4)] },
        { name: "ntfs.txt", extra: [0x0a, 0, 32, 0, 0, 0, 0, 0, 1, 0, 24, 0, ...ticks, ...ticks, ...ticks] },
        { name: "dos.txt" },
        { name: "nada.txt", date: 0 },
      ]),
    );
    expect(records.map((record) => record.modified)).toEqual([1_558_107_020_000, ntfs, new Date(2019, 4, 17, 10, 0, 0).getTime(), null]);
  });

  it("reads ZIP64 records and archives behind a self-extractor", async () => {
    const data = strToU8("contenido");
    for (const options of [{ zip64: true }, { prefix: 4096 }, { zip64: true, prefix: 100 }]) {
      const bytes = rawZip([{ name: "uno.txt", data }, { name: "dos.txt", data: deflateSync(data), size: data.length, crc: crc32(data), method: 8 }], options);
      const records = await open(bytes);
      expect(records.map((record) => [record.name, record.size])).toEqual([
        ["uno.txt", 9],
        ["dos.txt", 9],
      ]);
      for (const record of records) expect(text(await extractRecord(new Blob([bytes]), record))).toBe("contenido");
    }
  });

  it("names split, damaged, empty and foreign files", async () => {
    const whole = rawZip([{ name: "a.txt", data: strToU8("a") }]);
    expect(await readArchive(new Blob([rawZip([{ name: "a.txt" }], { disk: 2 })]))).toEqual({ problem: "split" });
    expect(await readArchive(new Blob([whole.slice(0, whole.length - 8)]))).toEqual({ problem: "damaged" });
    expect(await readArchive(new Blob([strToU8("no es un zip, es texto plano con más de veintidós bytes")]))).toEqual({ problem: "damaged" });
    expect(await readArchive(new Blob([ascii("PK")]))).toEqual({ problem: "damaged" });
    expect(await readArchive(new Blob([rawZip([])]))).toEqual({ records: [] });
  });

  it("explains entries it cannot open", async () => {
    const data = strToU8("hola");
    const bytes = rawZip([
      { name: "bzip.txt", data, method: 12 },
      { name: "fuerte.txt", data, flags: 0x41 },
      { name: "roto.txt", data, crc: 1 },
      { name: "basura.txt", data: Uint8Array.from([0xff, 0xff, 0xff]), size: 4, method: 8 },
    ]);
    const records = await open(bytes);
    expect(records.map((record) => readableProblem(record))).toEqual(["method", "encryption", null, null]);
    const problems = await Promise.all(records.map((record) => problemOf(extractRecord(new Blob([bytes]), record))));
    expect(problems).toEqual(["method", "encryption", "damaged", "damaged"]);
  });
});

function packFile(path: string, data: Uint8Array, modified: number | null, store: boolean) {
  return { path, size: data.length, modified, store, read: async () => data };
}

async function packed(...args: Parameters<typeof packArchive>) {
  const { blob, failed } = await packArchive(...args);
  return { bytes: new Uint8Array(await blob.arrayBuffer()), failed };
}

describe("packArchive", () => {
  it("keeps empty folders, dates and stored entries", async () => {
    const modified = Date.UTC(2019, 4, 17, 15, 30, 20);
    const { bytes } = await packed(
      [packFile("Año/Señal.txt", strToU8("hola hola hola hola"), modified, false), packFile("foto.jpg", Uint8Array.from([1, 2, 3]), null, true)],
      [
        { path: "Año", modified },
        { path: "vacia", modified },
      ],
    );
    const records = await open(bytes);
    expect(records.map((record) => [record.name, record.directory, record.method])).toEqual([
      ["Año/", true, 0],
      ["Año/Señal.txt", false, 8],
      ["foto.jpg", false, 0],
      ["vacia/", true, 0],
    ]);
    expect(records.map((record) => record.modified)).toEqual([modified, modified, expect.any(Number), modified]);
    expect(text(await extractRecord(new Blob([bytes]), records[1]))).toBe("hola hola hola hola");
  });

  it("accepts dates outside the ZIP range", async () => {
    const { bytes } = await packed([packFile("viejo.txt", strToU8("x"), 0, false)], []);
    const [record] = await open(bytes);
    expect(record.modified).toBe(0);
  });

  it("writes large files in pieces and reports the progress", async () => {
    const big = new Uint8Array(700 * 1024).map((_, index) => index % 251);
    const steps: { done: number; total: number; file: number }[] = [];
    let pauses = 0;
    const { bytes } = await packed([packFile("a.bin", big, null, false), packFile("b.jpg", Uint8Array.from([7, 8]), null, true)], [], {
      onProgress: (step) => steps.push(step),
      pause: async () => {
        pauses += 1;
      },
    });
    const records = await open(bytes);
    expect(records.map((record) => [record.name, record.method, record.size])).toEqual([
      ["a.bin", 8, big.length],
      ["b.jpg", 0, 2],
    ]);
    expect(await extractRecord(new Blob([bytes]), records[0])).toEqual(big);
    expect(steps.map((step) => step.file)).toEqual([1, 1, 1, 2]);
    expect(steps.at(-1)).toEqual({ done: big.length + 2, total: big.length + 2, file: 2 });
    expect(pauses).toBe(4);
  });

  it("leaves out files that can't be read", async () => {
    const broken = { path: "roto.txt", size: 3, modified: null, store: false, read: () => Promise.reject(new Error("gone")) };
    const { bytes, failed } = await packed([broken, packFile("bien.txt", strToU8("ok"), null, false)], []);
    expect(failed).toEqual(["roto.txt"]);
    expect((await open(bytes)).map((record) => record.name)).toEqual(["bien.txt"]);
  });
});
