import { describe, expect, it } from "vitest";
import { cleanImage, inspectImage, isClean, orientationSegment, parseExifDate, readExif } from "./metadata";

type Field = { tag: number; type: 2 | 3 | 4 | 5; value: string | number[] };

const ascii = (value: string) => Array.from(value, (char) => char.charCodeAt(0));
const be16 = (value: number) => [value >> 8, value & 0xff];
const be32 = (value: number) => [value >>> 24, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
const le32 = (value: number) => be32(value).reverse();
const zeros = (count: number) => new Array<number>(count).fill(0);

function tiff(little: boolean, ifd0: Field[], exif?: Field[], gps?: Field[]) {
  const u16 = (value: number) => (little ? be16(value).reverse() : be16(value));
  const u32 = (value: number) => (little ? le32(value) : be32(value));
  const encode = (field: Field) => {
    if (typeof field.value === "string") return [...ascii(field.value), 0];
    return field.type === 3 ? field.value.flatMap(u16) : field.value.flatMap(u32);
  };
  const countOf = (field: Field) =>
    typeof field.value === "string" ? field.value.length + 1 : field.type === 5 ? field.value.length / 2 : field.value.length;
  const pointers: Field[] = [];
  if (exif) pointers.push({ tag: 0x8769, type: 4, value: [0] });
  if (gps) pointers.push({ tag: 0x8825, type: 4, value: [0] });
  const ifds = [[...ifd0, ...pointers], ...(exif ? [exif] : []), ...(gps ? [gps] : [])];
  const offsets: number[] = [];
  let offset = 8;
  for (const fields of ifds) {
    offsets.push(offset);
    offset += 6 + fields.length * 12;
    for (const field of fields) {
      const length = encode(field).length;
      if (length > 4) offset += length + (length % 2);
    }
  }
  pointers.forEach((pointer, index) => {
    pointer.value = [offsets[index + 1]];
  });
  const out = [...ascii(little ? "II" : "MM"), ...u16(42), ...u32(8)];
  ifds.forEach((fields, index) => {
    let data = offsets[index] + 6 + fields.length * 12;
    const tail: number[] = [];
    out.push(...u16(fields.length));
    for (const field of fields) {
      const bytes = encode(field);
      out.push(...u16(field.tag), ...u16(field.type), ...u32(countOf(field)));
      if (bytes.length <= 4) {
        out.push(...bytes, ...zeros(4 - bytes.length));
      } else {
        out.push(...u32(data));
        tail.push(...bytes, ...zeros(bytes.length % 2));
        data += bytes.length + (bytes.length % 2);
      }
    }
    out.push(...u32(0), ...tail);
  });
  return out;
}

const camera = (orientation: number): Field[] => [
  { tag: 0x010f, type: 2, value: "Apple" },
  { tag: 0x0110, type: 2, value: "iPhone 13" },
  { tag: 0x0112, type: 3, value: [orientation] },
  { tag: 0x0131, type: 2, value: "17.1.1" },
];
const taken: Field[] = [{ tag: 0x9003, type: 2, value: "2024:03:03 14:22:05" }];
const place: Field[] = [
  { tag: 0x0001, type: 2, value: "S" },
  { tag: 0x0002, type: 5, value: [12, 1, 2, 1, 4704, 100] },
  { tag: 0x0003, type: 2, value: "W" },
  { tag: 0x0004, type: 5, value: [77, 1, 2, 1, 3408, 100] },
];
const photoFacts = {
  camera: "Apple iPhone 13",
  software: "17.1.1",
  takenAt: Date.UTC(2024, 2, 3, 14, 22, 5),
};

function expectLima(location: { latitude: number; longitude: number } | undefined) {
  expect(location?.latitude).toBeCloseTo(-12.0464, 6);
  expect(location?.longitude).toBeCloseTo(-77.0428, 6);
}

describe("readExif", () => {
  it("reads location, date, camera and program in both byte orders", () => {
    for (const little of [true, false]) {
      const exif = readExif(new Uint8Array(tiff(little, camera(6), taken, place)));
      expect(exif).toMatchObject({ ...photoFacts, orientation: 6, personal: false });
      expectLima(exif.location);
    }
  });

  it("reads the block with its Exif header too", () => {
    const exif = readExif(new Uint8Array([...ascii("Exif\0\0"), ...tiff(true, camera(1), taken, place)]));
    expect(exif).toMatchObject({ ...photoFacts, orientation: 1 });
    expectLima(exif.location);
  });

  it("names the camera once when the model repeats the brand", () => {
    const exif = readExif(
      new Uint8Array(
        tiff(false, [
          { tag: 0x010f, type: 2, value: "NIKON CORPORATION" },
          { tag: 0x0110, type: 2, value: "NIKON D750" },
        ]),
      ),
    );
    expect(exif.camera).toBe("NIKON D750");
  });

  it("flags personal tags and positions without coordinates", () => {
    expect(readExif(new Uint8Array(tiff(true, [{ tag: 0x013b, type: 2, value: "Ana Pérez" }]))).personal).toBe(true);
    const noFix = readExif(new Uint8Array(tiff(true, [], undefined, [{ tag: 0x0001, type: 2, value: "N" }])));
    expect(noFix).toMatchObject({ location: undefined, personal: true });
  });

  it("ignores a position at 0, 0", () => {
    const zero: Field[] = [
      { tag: 0x0002, type: 5, value: [0, 1, 0, 1, 0, 1] },
      { tag: 0x0004, type: 5, value: [0, 1, 0, 1, 0, 1] },
    ];
    expect(readExif(new Uint8Array(tiff(true, [], undefined, zero))).location).toBeUndefined();
  });

  it("never throws on truncated or broken data and shows what it can", () => {
    const full = tiff(false, camera(6), taken, place);
    for (let length = 0; length <= full.length; length += 1) {
      expect(() => readExif(new Uint8Array(full.slice(0, length)))).not.toThrow();
    }
    expect(readExif(new Uint8Array(full.slice(0, -60)))).toMatchObject({ camera: "Apple iPhone 13", location: undefined });

    const broken = new Uint8Array([...ascii("MM"), 0, 42, 0, 0, 0, 8, 0xff, 0xff, 0x87, 0x69, 0, 4, 0, 0, 0, 1, 0, 0, 0, 8]);
    expect(() => readExif(broken)).not.toThrow();
    expect(readExif(new Uint8Array(ascii("not exif at all")))).toEqual({ personal: false });
  });

  it("reads EXIF dates and rejects impossible ones", () => {
    expect(parseExifDate("2024:03:03 14:22:05")).toBe(Date.UTC(2024, 2, 3, 14, 22, 5));
    expect(parseExifDate("2024-03-03T14:22")).toBe(Date.UTC(2024, 2, 3, 14, 22));
    expect(parseExifDate("0000:00:00 00:00:00")).toBeUndefined();
    expect(parseExifDate("2023:02:30 10:00:00")).toBeUndefined();
    expect(parseExifDate("")).toBeUndefined();
  });
});

const segment = (marker: number, payload: number[]) => [0xff, marker, ...be16(payload.length + 2), ...payload];

function jpegParts(orientation: number) {
  return {
    app0: segment(0xe0, [...ascii("JFIF\0"), 1, 2, 0, 0, 72, 0, 72, 0, 0]),
    exif: segment(0xe1, [...ascii("Exif\0\0"), ...tiff(false, camera(orientation), taken, place)]),
    xmp: segment(0xe1, [...ascii("http://ns.adobe.com/xap/1.0/\0"), ...ascii("<x:xmpmeta>Lima</x:xmpmeta>")]),
    extendedXmp: segment(0xe1, [
      ...ascii("http://ns.adobe.com/xmp/extension/\0"),
      ...ascii("0123456789ABCDEF0123456789ABCDEF"),
      ...be32(8),
      ...be32(0),
      ...ascii("<x:xmpm>"),
    ]),
    icc: segment(0xe2, [...ascii("ICC_PROFILE\0"), 1, 1, ...Array.from({ length: 40 }, (_, index) => index)]),
    mpf: segment(0xe2, [...ascii("MPF\0"), ...ascii("MM"), 0, 42, 0, 0, 0, 8]),
    iptc: segment(0xed, [...ascii("Photoshop 3.0\0"), ...ascii("8BIM"), 4, 4, 0, 0, 0, 0, 0, 4, 0x1c, 2, 0x50, 0]),
    comment: segment(0xfe, ascii("Casa de la abuela")),
    adobe: segment(0xee, [...ascii("Adobe"), 0, 100, 0, 0, 0, 0, 1]),
    image: [
      ...segment(0xdb, [0, ...Array.from({ length: 64 }, (_, index) => index + 1)]),
      ...segment(0xc0, [8, 0, 2, 0, 2, 1, 1, 0x11, 0]),
      ...segment(0xc4, [0, ...zeros(16)]),
      ...segment(0xda, [1, 1, 0, 0, 63, 0]),
      0x12,
      0xff,
      0x00,
      0x34,
      0xff,
      0xd0,
      0x56,
      0xff,
      0xff,
      0xd9,
    ],
    trailer: [...ascii("MotionPhoto_Data"), 1, 2, 3],
  };
}

function jpeg(orientation: number) {
  const parts = jpegParts(orientation);
  return {
    parts,
    bytes: new Uint8Array([
      0xff,
      0xd8,
      ...parts.app0,
      ...parts.exif,
      ...parts.xmp,
      ...parts.extendedXmp,
      ...parts.icc,
      ...parts.mpf,
      ...parts.iptc,
      ...parts.comment,
      ...parts.adobe,
      ...parts.image,
      ...parts.trailer,
    ]),
  };
}

describe("JPEG", () => {
  it("says what the photo reveals", () => {
    const report = inspectImage(jpeg(6).bytes);
    expect(report).toMatchObject({ status: "ready", kind: "jpeg", ...photoFacts, other: true });
    expectLima(report.status === "ready" ? report.location : undefined);
  });

  it("drops Exif, XMP, IPTC, comments and what follows the image, and keeps the rest byte for byte", () => {
    const { parts, bytes } = jpeg(6);
    const cleaned = cleanImage(bytes);
    expect(Array.from(cleaned ?? [])).toEqual([
      0xff,
      0xd8,
      ...parts.app0,
      ...orientationSegment(6),
      ...parts.icc,
      ...parts.adobe,
      ...parts.image,
    ]);
    expect(isClean(inspectImage(cleaned ?? new Uint8Array()))).toBe(true);
  });

  it("writes no Exif at all when the photo is upright", () => {
    const { parts, bytes } = jpeg(1);
    expect(Array.from(cleanImage(bytes) ?? [])).toEqual([0xff, 0xd8, ...parts.app0, ...parts.icc, ...parts.adobe, ...parts.image]);
  });

  it("keeps only the orientation in the Exif it writes back", () => {
    expect(readExif(orientationSegment(8).subarray(4))).toEqual({
      orientation: 8,
      camera: undefined,
      software: undefined,
      takenAt: undefined,
      location: undefined,
      personal: false,
    });
  });

  it("leaves a photo without data as it was", () => {
    const { parts } = jpeg(1);
    const plain = new Uint8Array([0xff, 0xd8, ...parts.app0, ...parts.image]);
    expect(isClean(inspectImage(plain))).toBe(true);
    expect(Array.from(cleanImage(plain) ?? [])).toEqual(Array.from(plain));
  });

  it("handles cut files without throwing", () => {
    const { parts, bytes } = jpeg(6);
    for (let length = 0; length <= bytes.length; length += 1) {
      const part = bytes.slice(0, length);
      expect(() => inspectImage(part)).not.toThrow();
      expect(() => cleanImage(part)).not.toThrow();
    }
    const insideExif = bytes.slice(0, 2 + parts.app0.length + 20);
    expect(inspectImage(insideExif)).toEqual({ status: "broken" });
    expect(cleanImage(insideExif)).toBeUndefined();

    const cut = bytes.length - parts.trailer.length - 6;
    expect(Array.from(cleanImage(bytes.slice(0, cut)) ?? [])).toEqual([
      0xff,
      0xd8,
      ...parts.app0,
      ...orientationSegment(6),
      ...parts.icc,
      ...parts.adobe,
      ...parts.image.slice(0, -6),
    ]);
  });
});

const crcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function crc32(bytes: ArrayLike<number>) {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) crc = crcTable[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: number[]) {
  const body = [...ascii(type), ...data];
  return [...be32(data.length), ...body, ...be32(crc32(body))];
}

const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const orientationTiff = (orientation: number) => Array.from(orientationSegment(orientation).subarray(10));

function readPngChunks(bytes: Uint8Array) {
  const chunks: { type: string; crcOk: boolean }[] = [];
  let at = 8;
  while (at + 12 <= bytes.length) {
    const size = (bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3];
    const body = bytes.subarray(at + 4, at + 8 + size);
    const stored = ((bytes[at + 8 + size] << 24) | (bytes[at + 9 + size] << 16) | (bytes[at + 10 + size] << 8) | bytes[at + 11 + size]) >>> 0;
    chunks.push({ type: String.fromCharCode(...body.subarray(0, 4)), crcOk: crc32(body) === stored });
    at += 12 + size;
  }
  return chunks;
}

describe("PNG", () => {
  const ihdr = pngChunk("IHDR", [...be32(2), ...be32(2), 8, 6, 0, 0, 0]);
  const iccp = pngChunk("iCCP", [...ascii("icc\0"), 0, 0x78, 0x9c, 1, 2, 3]);
  const phys = pngChunk("pHYs", [...be32(2835), ...be32(2835), 1]);
  const idat = pngChunk("IDAT", [0x78, 0x9c, 0x63, 0x60, 0, 0, 0, 2, 0, 1]);
  const iend = pngChunk("IEND", []);
  const png = new Uint8Array([
    ...pngSignature,
    ...ihdr,
    ...iccp,
    ...pngChunk("tEXt", ascii("Author\0Ana")),
    ...phys,
    ...pngChunk("zTXt", [...ascii("Comment\0"), 0, 0x78, 0x9c, 3, 0]),
    ...pngChunk("eXIf", tiff(true, camera(1), taken, place)),
    ...pngChunk("iTXt", [...ascii("XML:com.adobe.xmp\0"), 0, 0, 0, 0, ...ascii("<x:xmpmeta/>")]),
    ...idat,
    ...pngChunk("tIME", [0x07, 0xe8, 3, 3, 14, 22, 5]),
    ...iend,
    ...ascii("extra"),
  ]);

  it("says what the image reveals", () => {
    const report = inspectImage(png);
    expect(report).toMatchObject({ status: "ready", kind: "png", ...photoFacts, other: true });
    expectLima(report.status === "ready" ? report.location : undefined);
  });

  it("drops text, Exif and time chunks and keeps a valid file", () => {
    const cleaned = cleanImage(png) ?? new Uint8Array();
    expect(Array.from(cleaned)).toEqual([...pngSignature, ...ihdr, ...iccp, ...phys, ...idat, ...iend]);
    expect(Array.from(cleaned.subarray(0, 8))).toEqual(pngSignature);
    expect(readPngChunks(cleaned)).toEqual(
      ["IHDR", "iCCP", "pHYs", "IDAT", "IEND"].map((type) => ({ type, crcOk: true })),
    );
    expect(isClean(inspectImage(cleaned))).toBe(true);
  });

  it("keeps only the orientation when the image is turned", () => {
    const turned = new Uint8Array([
      ...pngSignature,
      ...ihdr,
      ...pngChunk("tEXt", ascii("Author\0Ana")),
      ...pngChunk("eXIf", tiff(false, camera(6), taken, place)),
      ...idat,
      ...iend,
    ]);
    const cleaned = cleanImage(turned) ?? new Uint8Array();
    expect(Array.from(cleaned)).toEqual([...pngSignature, ...ihdr, ...pngChunk("eXIf", orientationTiff(6)), ...idat, ...iend]);
    expect(readPngChunks(cleaned).every((chunk) => chunk.crcOk)).toBe(true);
    expect(inspectImage(cleaned)).toEqual({ status: "ready", kind: "png", other: false });
    expect(cleanImage(cleaned)).toEqual(cleaned);
  });

  it("refuses a chunk cut short", () => {
    const cut = png.slice(0, 8 + ihdr.length + 6);
    expect(inspectImage(cut)).toEqual({ status: "broken" });
    expect(cleanImage(cut)).toBeUndefined();
  });
});

describe("WebP", () => {
  const riff = (type: string, data: number[]) => [...ascii(type), ...le32(data.length), ...data, ...zeros(data.length % 2)];
  const webp = (chunks: number[][], extra = 0) => {
    const body = [...ascii("WEBP"), ...chunks.flat()];
    return new Uint8Array([...ascii("RIFF"), ...le32(body.length + extra), ...body]);
  };
  const vp8x = (flags: number) => riff("VP8X", [flags, 0, 0, 0, 99, 0, 0, 49, 0, 0]);
  const iccp = riff("ICCP", [1, 2, 3]);
  const alph = riff("ALPH", [0, 1, 2, 3]);
  const vp8 = riff("VP8 ", [0x30, 0x01, 0x00, 0x9d, 0x01, 0x2a, 100, 0, 50, 0, 1]);
  const exif = riff("EXIF", tiff(true, camera(1), taken, place));
  const xmp = riff("XMP ", ascii("<x:xmpmeta/>"));

  it("says what the image reveals", () => {
    const report = inspectImage(webp([vp8x(0x3c), iccp, alph, vp8, exif, xmp]));
    expect(report).toMatchObject({ status: "ready", kind: "webp", ...photoFacts, other: true });
    expectLima(report.status === "ready" ? report.location : undefined);
  });

  it("drops the EXIF and XMP chunks, clears their flags and fixes the size", () => {
    const cleaned = cleanImage(webp([vp8x(0x3c), iccp, exif, alph, vp8, xmp])) ?? new Uint8Array();
    const expected = webp([vp8x(0x30), iccp, alph, vp8]);
    expect(Array.from(cleaned)).toEqual(Array.from(expected));
    expect(cleaned[20]).toBe(0x30);
    expect(cleaned[4] | (cleaned[5] << 8) | (cleaned[6] << 16) | (cleaned[7] << 24)).toBe(cleaned.length - 8);
    expect(isClean(inspectImage(cleaned))).toBe(true);
  });

  it("keeps only the orientation when the image is turned", () => {
    const turned = riff("EXIF", tiff(true, camera(6), taken, place));
    const cleaned = cleanImage(webp([vp8x(0x3c), iccp, turned, alph, vp8, xmp])) ?? new Uint8Array();
    expect(Array.from(cleaned)).toEqual(Array.from(webp([vp8x(0x38), iccp, riff("EXIF", orientationTiff(6)), alph, vp8])));
    expect(cleaned[4] | (cleaned[5] << 8) | (cleaned[6] << 16) | (cleaned[7] << 24)).toBe(cleaned.length - 8);
    expect(inspectImage(cleaned)).toEqual({ status: "ready", kind: "webp", other: false });
  });

  it("reads an EXIF chunk that starts with the Exif header", () => {
    const prefixed = riff("EXIF", [...ascii("Exif\0\0"), ...tiff(false, camera(1), taken, place)]);
    expect(inspectImage(webp([vp8x(0x08), vp8, prefixed]))).toMatchObject(photoFacts);
  });

  it("fixes a size that claims more than the file has, and refuses a cut chunk", () => {
    const cleaned = cleanImage(webp([vp8x(0x08), vp8, exif], 40)) ?? new Uint8Array();
    expect(Array.from(cleaned)).toEqual(Array.from(webp([vp8x(0), vp8])));
    const cut = webp([vp8x(0x08), vp8, exif]).slice(0, 12 + vp8x(0).length + 10);
    expect(inspectImage(cut)).toEqual({ status: "broken" });
    expect(cleanImage(cut)).toBeUndefined();
  });
});

describe("HEIF", () => {
  const box = (type: string, data: number[]) => [...be32(data.length + 8), ...ascii(type), ...data];
  const fullBox = (type: string, version: number, data: number[]) => box(type, [version, 0, 0, 0, ...data]);
  const ftyp = box("ftyp", [...ascii("heic"), 0, 0, 0, 0, ...ascii("mif1heic")]);
  const hdlr = fullBox("hdlr", 0, [0, 0, 0, 0, ...ascii("pict"), ...zeros(13)]);
  const infe = (id: number, type: string, extra: number[] = []) =>
    fullBox("infe", 2, [...be16(id), 0, 0, ...ascii(type), 0, ...extra]);
  const exifItem = (fields: number[]) => [...be32(6), ...ascii("Exif\0\0"), ...fields];

  function heif(exif: number[] | undefined, { inMeta = false, xmp = false } = {}) {
    const items = [
      infe(1, exif ? "Exif" : "hvc1"),
      infe(2, "hvc1"),
      ...(xmp ? [infe(3, "mime", [...ascii("application/rdf+xml"), 0])] : []),
    ];
    const iinf = fullBox("iinf", 0, [...be16(items.length), ...items.flat()]);
    const length = exif?.length ?? 0;
    const extent = (offset: number) => [...be16(1), ...be32(offset), ...be32(length)];
    const iloc = (offset: number) => fullBox("iloc", 1, [0x44, 0x00, ...be16(1), ...be16(1), 0, inMeta ? 1 : 0, 0, 0, ...extent(offset)]);
    const idat = inMeta && exif ? box("idat", exif) : [];
    const meta = (offset: number) => fullBox("meta", 0, [...hdlr, ...iinf, ...iloc(offset), ...idat]);
    const start = ftyp.length + meta(0).length + 8;
    const mdat = box("mdat", [...(inMeta ? [] : (exif ?? [])), 1, 2, 3, 4]);
    return new Uint8Array([...ftyp, ...meta(inMeta ? 0 : start), ...mdat]);
  }

  it("says what an iPhone photo reveals", () => {
    const report = inspectImage(heif(exifItem(tiff(false, camera(6), taken, place)), { xmp: true }));
    expect(report).toMatchObject({ status: "ready", kind: "heif", ...photoFacts, other: true });
    expectLima(report.status === "ready" ? report.location : undefined);
  });

  it("reads Exif stored inside the meta box", () => {
    const report = inspectImage(heif(exifItem(tiff(true, camera(1), taken, place)), { inMeta: true }));
    expect(report).toMatchObject({ status: "ready", kind: "heif", ...photoFacts, other: false });
    expectLima(report.status === "ready" ? report.location : undefined);
  });

  it("reports a photo without Exif as clean, and never cleans it in place", () => {
    const bare = heif(undefined);
    expect(inspectImage(bare)).toEqual({ status: "ready", kind: "heif", other: false });
    expect(isClean(inspectImage(bare))).toBe(true);
    expect(cleanImage(heif(exifItem(tiff(false, camera(6), taken, place))))).toBeUndefined();
  });

  it("handles cut files without throwing", () => {
    const full = heif(exifItem(tiff(false, camera(6), taken, place)), { xmp: true });
    for (let length = 0; length <= full.length; length += 1) {
      expect(() => inspectImage(full.slice(0, length))).not.toThrow();
    }
    expect(inspectImage(full.slice(0, -2))).toEqual({ status: "broken" });
    expect(inspectImage(full.slice(0, 12))).toEqual({ status: "unsupported" });
  });
});

describe("other formats", () => {
  it("says GIF and the like can't be cleaned here", () => {
    const gif = new Uint8Array([...ascii("GIF89a"), 1, 0, 1, 0, 0, 0, 0, 0x3b]);
    expect(inspectImage(gif)).toEqual({ status: "unsupported" });
    expect(cleanImage(gif)).toBeUndefined();
    expect(inspectImage(new Uint8Array())).toEqual({ status: "unsupported" });
  });
});
