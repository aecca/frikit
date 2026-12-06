import { describe, expect, it } from "vitest";
import { type ExifDirectory, readExifTags, readMetadata } from "./metadata";

type Field = { tag: number; type: number; count: number; bytes: (little: boolean) => number[] };
type Layout = Partial<Record<ExifDirectory, Field[]>>;

const codes = (text: string) => Array.from(text, (char) => char.charCodeAt(0));
const utf8 = (text: string) => Array.from(new TextEncoder().encode(text));
const be16 = (value: number) => [(value >> 8) & 0xff, value & 0xff];
const be32 = (value: number) => [value >>> 24, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
const order = (bytes: number[], little: boolean) => (little ? bytes.reverse() : bytes);
const u16 = (value: number, little: boolean) => order(be16(value), little);
const u32 = (value: number, little: boolean) => order(be32(value), little);
const zeros = (count: number) => new Array<number>(count).fill(0);

const text = (tag: number, value: string): Field => ({ tag, type: 2, count: utf8(value).length + 1, bytes: () => [...utf8(value), 0] });
const raw = (tag: number, type: 1 | 2 | 7, bytes: number[]): Field => ({ tag, type, count: bytes.length, bytes: () => bytes });
const shorts = (tag: number, ...values: number[]): Field => ({
  tag,
  type: 3,
  count: values.length,
  bytes: (little) => values.flatMap((value) => u16(value, little)),
});
const longs = (tag: number, ...values: number[]): Field => ({
  tag,
  type: 4,
  count: values.length,
  bytes: (little) => values.flatMap((value) => u32(value, little)),
});
const rationals = (tag: number, type: 5 | 10, ...pairs: [number, number][]): Field => ({
  tag,
  type,
  count: pairs.length,
  bytes: (little) => pairs.flatMap(([numerator, denominator]) => [...u32(numerator >>> 0, little), ...u32(denominator >>> 0, little)]),
});
const typed = (tag: number, type: 6 | 8 | 9 | 11 | 12, values: number[]): Field => {
  const size = { 6: 1, 8: 2, 9: 4, 11: 4, 12: 8 }[type];
  return {
    tag,
    type,
    count: values.length,
    bytes: (little) =>
      values.flatMap((value) => {
        const view = new DataView(new ArrayBuffer(size));
        if (type === 6) view.setInt8(0, value);
        if (type === 8) view.setInt16(0, value, little);
        if (type === 9) view.setInt32(0, value, little);
        if (type === 11) view.setFloat32(0, value, little);
        if (type === 12) view.setFloat64(0, value, little);
        return Array.from(new Uint8Array(view.buffer));
      }),
  };
};

const directories: ExifDirectory[] = ["image", "exif", "gps", "interop", "thumbnail"];

function tiff(little: boolean, layout: Layout) {
  const present = directories.filter((directory) => directory === "image" || layout[directory]);
  const offsets = new Map<ExifDirectory, number>();
  const fieldsOf = (directory: ExifDirectory) => {
    const own = layout[directory] ?? [];
    const pointer = (tag: number, target: ExifDirectory) => (layout[target] ? [longs(tag, offsets.get(target) ?? 0)] : []);
    if (directory === "image") return [...own, ...pointer(0x8769, "exif"), ...pointer(0x8825, "gps")];
    if (directory === "exif") return [...own, ...pointer(0xa005, "interop")];
    return own;
  };
  const sizeOf = (fields: Field[]) =>
    6 + fields.length * 12 + fields.reduce((sum, field) => sum + (field.bytes(little).length > 4 ? field.bytes(little).length + (field.bytes(little).length % 2) : 0), 0);
  let at = 8;
  for (const directory of present) {
    offsets.set(directory, at);
    at += sizeOf(fieldsOf(directory));
  }
  const out = [...codes(little ? "II" : "MM"), ...u16(42, little), ...u32(8, little)];
  for (const directory of present) {
    const fields = fieldsOf(directory);
    let data = (offsets.get(directory) ?? 0) + 6 + fields.length * 12;
    const tail: number[] = [];
    out.push(...u16(fields.length, little));
    for (const field of fields) {
      const bytes = field.bytes(little);
      out.push(...u16(field.tag, little), ...u16(field.type, little), ...u32(field.count, little));
      if (bytes.length <= 4) {
        out.push(...bytes, ...zeros(4 - bytes.length));
      } else {
        out.push(...u32(data, little));
        tail.push(...bytes, ...zeros(bytes.length % 2));
        data += bytes.length + (bytes.length % 2);
      }
    }
    out.push(...u32(directory === "image" ? (offsets.get("thumbnail") ?? 0) : 0, little), ...tail);
  }
  return out;
}

const photo: Layout = {
  image: [
    text(0x010f, "Apple"),
    text(0x0110, "iPhone 15 Pro"),
    shorts(0x0112, 6),
    rationals(0x011a, 5, [72, 1]),
    raw(0x9c9d, 1, [...Array.from("Ana Pérez", (char) => [char.charCodeAt(0), 0]).flat(), 0, 0]),
  ],
  exif: [
    rationals(0x829a, 5, [1, 250]),
    rationals(0x829d, 5, [18, 10]),
    shorts(0x8827, 100),
    raw(0x9000, 7, codes("0232")),
    rationals(0x9204, 10, [-1, 3]),
    raw(0x9286, 7, [...codes("ASCII\0\0\0"), ...codes("Casa de la abuela")]),
    raw(0x927c, 7, Array.from({ length: 100 }, (_, index) => index)),
    shorts(0x9214, 2013, 1511, 2217, 1330),
  ],
  gps: [
    raw(0x0000, 1, [2, 2, 0, 0]),
    text(0x0001, "S"),
    rationals(0x0002, 5, [12, 1], [2, 1], [4704, 100]),
    raw(0x0005, 1, [0]),
    rationals(0x0006, 5, [1545, 10]),
    raw(0x001b, 7, [...codes("ASCII\0\0\0"), ...codes("GPS")]),
  ],
  interop: [text(0x0001, "R98"), raw(0x0002, 7, codes("0100"))],
  thumbnail: [shorts(0x0103, 6), longs(0x0201, 4000), longs(0x0202, 8123)],
};

describe("readExifTags", () => {
  it("lists every tag of every directory, in both byte orders, without the pointers between them", () => {
    for (const little of [true, false]) {
      const tags = readExifTags(new Uint8Array(tiff(little, photo)));
      expect(tags.map(({ directory, tag }) => `${directory}:${tag.toString(16)}`)).toEqual([
        "image:10f",
        "image:110",
        "image:112",
        "image:11a",
        "image:9c9d",
        "exif:829a",
        "exif:829d",
        "exif:8827",
        "exif:9000",
        "exif:9204",
        "exif:9286",
        "exif:927c",
        "exif:9214",
        "gps:0",
        "gps:1",
        "gps:2",
        "gps:5",
        "gps:6",
        "gps:1b",
        "interop:1",
        "interop:2",
        "thumbnail:103",
        "thumbnail:201",
        "thumbnail:202",
      ]);
    }
  });

  it("decodes each value by its type", () => {
    const values = new Map(readExifTags(new Uint8Array(tiff(false, photo))).map(({ directory, tag, value }) => [`${directory}:${tag.toString(16)}`, value]));
    expect(values.get("image:10f")).toEqual({ text: "Apple" });
    expect(values.get("image:112")).toEqual({ numbers: [6] });
    expect(values.get("image:11a")).toEqual({ ratios: [[72, 1]] });
    expect(values.get("image:9c9d")).toEqual({ text: "Ana Pérez" });
    expect(values.get("exif:829a")).toEqual({ ratios: [[1, 250]] });
    expect(values.get("exif:9000")).toEqual({ text: "0232" });
    expect(values.get("exif:9204")).toEqual({ ratios: [[-1, 3]] });
    expect(values.get("exif:9286")).toEqual({ text: "Casa de la abuela" });
    expect(values.get("exif:927c")).toEqual({ bytes: 100 });
    expect(values.get("exif:9214")).toEqual({ numbers: [2013, 1511, 2217, 1330] });
    expect(values.get("gps:0")).toEqual({ numbers: [2, 2, 0, 0] });
    expect(values.get("gps:2")).toEqual({ ratios: [[12, 1], [2, 1], [4704, 100]] });
    expect(values.get("gps:1b")).toEqual({ text: "GPS" });
    expect(values.get("interop:2")).toEqual({ text: "0100" });
    expect(values.get("thumbnail:202")).toEqual({ numbers: [8123] });
  });

  it("reads signed and floating point numbers", () => {
    for (const little of [true, false]) {
      const tags = readExifTags(
        new Uint8Array(tiff(little, { image: [typed(0x1, 6, [-5]), typed(0x2, 8, [-300, 7]), typed(0x3, 9, [-70000]), typed(0x4, 11, [1.5]), typed(0x5, 12, [-0.25])] })),
      );
      expect(tags.map(({ value }) => value)).toEqual([
        { numbers: [-5] },
        { numbers: [-300, 7] },
        { numbers: [-70000] },
        { numbers: [1.5] },
        { numbers: [-0.25] },
      ]);
    }
  });

  it("reads UTF-8 and Latin-1 text and tidies spaces and control characters", () => {
    const tags = readExifTags(
      new Uint8Array(
        tiff(true, {
          image: [
            text(0x013b, "  José\tNuñez  "),
            raw(0x8298, 2, [...codes("© José"), 0]),
            raw(0x010e, 2, [...codes("Lima"), 0, ...codes("junk")]),
          ],
        }),
      ),
    );
    expect(tags.map(({ value }) => value)).toEqual([{ text: "José Nuñez" }, { text: "© José" }, { text: "Lima" }]);
  });

  it("reads comments in Unicode in the file's byte order, and empty ones as empty", () => {
    for (const little of [true, false]) {
      const wide = Array.from("Hola", (char) => order([0, char.charCodeAt(0)], little)).flat();
      const tags = readExifTags(
        new Uint8Array(
          tiff(little, {
            image: [],
            exif: [raw(0x9286, 7, [...codes("UNICODE\0"), ...wide])],
            gps: [raw(0x001c, 7, [...zeros(8), ...codes("    ")])],
          }),
        ),
      );
      expect(tags.map(({ value }) => value)).toEqual([{ text: "Hola" }, { text: "" }]);
    }
  });

  it("reads each directory once even when pointers loop", () => {
    const bytes = tiff(false, { image: [text(0x010f, "Canon")] });
    bytes.splice(bytes.length - 4 - 6, 4, ...be32(8));
    expect(readExifTags(new Uint8Array(bytes)).map(({ directory }) => directory)).toEqual(["image"]);
  });

  it("never throws on cut or foreign data", () => {
    const full = tiff(true, photo);
    for (let length = 0; length <= full.length; length += 1) {
      expect(() => readExifTags(new Uint8Array(full.slice(0, length)))).not.toThrow();
    }
    expect(readExifTags(new Uint8Array(codes("not exif at all")))).toEqual([]);
    expect(readExifTags(new Uint8Array([...codes("Exif\0\0"), ...tiff(false, { image: [text(0x010f, "Sony")] })]))).toEqual([
      { directory: "image", tag: 0x010f, value: { text: "Sony" } },
    ]);
  });
});

const segment = (marker: number, payload: number[]) => [0xff, marker, ...be16(payload.length + 2), ...payload];
const imageData = [
  ...segment(0xdb, [0, ...Array.from({ length: 64 }, (_, index) => index + 1)]),
  ...segment(0xc0, [8, 0, 2, 0, 2, 1, 1, 0x11, 0]),
  ...segment(0xda, [1, 1, 0, 0, 63, 0]),
  0x12,
  0x34,
  0xff,
  0xd9,
];
const exifTiff = tiff(false, { image: [text(0x010f, "Apple"), shorts(0x0112, 6)] });

describe("readMetadata", () => {
  it("lists the Exif tags and every other block a JPEG carries", () => {
    const xmp = [...codes("http://ns.adobe.com/xap/1.0/\0"), ...codes("<x:xmpmeta/>")];
    const extended = [...codes("http://ns.adobe.com/xmp/extension/\0"), ...codes("0123456789ABCDEF0123456789ABCDEF"), ...zeros(8), 1, 2];
    const mpf = [...codes("MPF\0"), ...codes("MM"), 0, 42, 0, 0, 0, 8];
    const icc = [...codes("ICC_PROFILE\0"), 1, 1, 9, 9, 9];
    const iptc = [...codes("Photoshop 3.0\0"), ...codes("8BIM"), 4, 4, 0, 0, 0, 0, 0, 4, 0x1c, 2, 0x50, 0];
    const bytes = new Uint8Array([
      0xff,
      0xd8,
      ...segment(0xe0, [...codes("JFIF\0"), 1, 2, 0, 0, 72, 0, 72, 0, 0]),
      ...segment(0xe1, [...codes("Exif\0\0"), ...exifTiff]),
      ...segment(0xe1, xmp),
      ...segment(0xe1, extended),
      ...segment(0xe2, icc),
      ...segment(0xe2, mpf),
      ...segment(0xed, iptc),
      ...segment(0xfe, codes("Casa de la abuela")),
      ...segment(0xe1, codes("other")),
      ...imageData,
      ...codes("MotionPhoto_Data"),
    ]);
    expect(readMetadata(bytes)).toEqual({
      kind: "jpeg",
      tags: [
        { directory: "image", tag: 0x010f, value: { text: "Apple" } },
        { directory: "image", tag: 0x0112, value: { numbers: [6] } },
      ],
      blocks: [
        { kind: "xmp", size: xmp.length + extended.length },
        { kind: "mpf", size: mpf.length },
        { kind: "iptc", size: iptc.length },
        { kind: "comment", text: "Casa de la abuela", size: 17 },
        { kind: "segment", size: 5 },
        { kind: "trailer", size: 16 },
      ],
    });
  });

  it("finds nothing in a JPEG without data", () => {
    expect(readMetadata(new Uint8Array([0xff, 0xd8, ...imageData]))).toEqual({ kind: "jpeg", tags: [], blocks: [] });
  });

  it("reads PNG text, time and Exif chunks", () => {
    const chunk = (type: string, data: number[]) => [...be32(data.length), ...codes(type), ...data, 0, 0, 0, 0];
    const bytes = new Uint8Array([
      0x89,
      0x50,
      0x4e,
      0x47,
      0x0d,
      0x0a,
      0x1a,
      0x0a,
      ...chunk("IHDR", [...be32(2), ...be32(2), 8, 6, 0, 0, 0]),
      ...chunk("tEXt", codes("Author\0Ana")),
      ...chunk("zTXt", [...codes("Comment\0"), 0, 0x78, 0x9c, 3, 0]),
      ...chunk("iTXt", [...codes("Description\0"), 0, 0, ...codes("es\0Descripción\0"), ...utf8("Cumpleaños")]),
      ...chunk("iTXt", [...codes("XML:com.adobe.xmp\0"), 0, 0, 0, 0, ...codes("<x:xmpmeta/>")]),
      ...chunk("eXIf", exifTiff),
      ...chunk("tIME", [0x07, 0xe8, 3, 3, 14, 22, 5]),
      ...chunk("IDAT", [0x78, 0x9c, 0x63, 0x60, 0, 0, 0, 2, 0, 1]),
      ...chunk("IEND", []),
    ]);
    const metadata = readMetadata(bytes);
    expect(metadata?.tags.map(({ tag }) => tag)).toEqual([0x010f, 0x0112]);
    expect(metadata?.blocks).toEqual([
      { kind: "text", key: "Author", text: "Ana", size: 10 },
      { kind: "text", key: "Comment", text: "", size: 13 },
      { kind: "text", key: "Description", text: "Cumpleaños", size: 40 },
      { kind: "xmp", size: 34 },
      { kind: "time", time: Date.UTC(2024, 2, 3, 14, 22, 5) },
    ]);
  });

  it("reads WebP Exif and XMP chunks and what follows the file", () => {
    const le32 = (value: number) => be32(value).reverse();
    const riff = (type: string, data: number[]) => [...codes(type), ...le32(data.length), ...data, ...zeros(data.length % 2)];
    const body = [...codes("WEBP"), ...riff("VP8 ", [0x30, 0x01, 0x00, 0x9d, 0x01, 0x2a, 100, 0, 50, 0, 1]), ...riff("EXIF", exifTiff), ...riff("XMP ", codes("<x/>"))];
    const bytes = new Uint8Array([...codes("RIFF"), ...le32(body.length), ...body, 1, 2, 3]);
    expect(readMetadata(bytes)).toMatchObject({
      kind: "webp",
      tags: [{ tag: 0x010f }, { tag: 0x0112 }],
      blocks: [
        { kind: "xmp", size: 4 },
        { kind: "trailer", size: 3 },
      ],
    });
  });

  it("gives nothing for other formats or broken files", () => {
    expect(readMetadata(new Uint8Array([...codes("GIF89a"), 1, 0, 1, 0, 0, 0, 0, 0x3b]))).toBeUndefined();
    expect(readMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff]))).toBeUndefined();
  });
});
