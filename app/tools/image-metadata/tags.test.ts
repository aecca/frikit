import { describe, expect, it } from "vitest";
import en from "~/i18n/en";
import es from "~/i18n/es";
import type { ExifDirectory, ExifValue, Metadata, MetadataBlock } from "~/lib/metadata";
import { describeMetadata, removal, removedCount, type Section } from "./tags";

const spanish = es.tools["image-metadata"];
const english = en.tools["image-metadata"];

function tag(directory: ExifDirectory, id: number, value: ExifValue) {
  return { directory, tag: id, value };
}

function photo(tags: Metadata["tags"], blocks: MetadataBlock[] = []): Metadata {
  return { kind: "jpeg", tags, blocks };
}

function plain(sections: Section[]) {
  return sections.map(({ group, rows }) => ({
    group,
    rows: rows.map((row) => ({ ...row, value: row.value.replace(/\s/g, " ") })),
  }));
}

const phone = photo([
  tag("image", 0x010f, { text: "Apple" }),
  tag("image", 0x0110, { text: "iPhone 15 Pro" }),
  tag("image", 0x0112, { numbers: [6] }),
  tag("image", 0x011a, { ratios: [[72, 1]] }),
  tag("image", 0x011b, { ratios: [[72, 1]] }),
  tag("image", 0x0128, { numbers: [2] }),
  tag("image", 0x0131, { text: "17.4" }),
  tag("image", 0x0132, { text: "2024:05:01 09:10:00" }),
  tag("exif", 0x829a, { ratios: [[1, 250]] }),
  tag("exif", 0x829d, { ratios: [[178, 100]] }),
  tag("exif", 0x8827, { numbers: [100] }),
  tag("exif", 0x9000, { text: "0232" }),
  tag("exif", 0x9003, { text: "2024:05:01 09:03:22" }),
  tag("exif", 0x9011, { text: "-05:00" }),
  tag("exif", 0x9204, { ratios: [[0, 1]] }),
  tag("exif", 0x9209, { numbers: [16] }),
  tag("exif", 0x920a, { ratios: [[669, 100]] }),
  tag("exif", 0xa405, { numbers: [24] }),
  tag("exif", 0xa432, { ratios: [[2220, 1000], [9000, 1000], [178, 100], [280, 100]] }),
  tag("exif", 0xa434, { text: "iPhone 15 Pro back triple camera 6.765mm f/1.78" }),
  tag("gps", 0x01, { text: "S" }),
  tag("gps", 0x02, { ratios: [[12, 1], [2, 1], [4704, 100]] }),
  tag("gps", 0x03, { text: "W" }),
  tag("gps", 0x04, { ratios: [[77, 1], [2, 1], [3408, 100]] }),
  tag("gps", 0x05, { numbers: [0] }),
  tag("gps", 0x06, { ratios: [[154, 1]] }),
  tag("gps", 0x1f, { ratios: [[5, 1]] }),
]);

describe("describeMetadata", () => {
  it("groups a phone photo's tags with readable names and values", () => {
    expect(plain(describeMetadata(phone, spanish, "es-419"))).toEqual([
      {
        group: "camera",
        rows: [
          { name: "Marca", value: "Apple" },
          { name: "Modelo", value: "iPhone 15 Pro" },
          { name: "Lente", value: "iPhone 15 Pro back triple camera 6.765mm f/1.78" },
          { name: "Especificación del lente", value: "2.2–9 mm f/1.8–2.8" },
          { name: "Programa", value: "17.4" },
        ],
      },
      {
        group: "shot",
        rows: [
          { name: "Tiempo de exposición", value: "1/250 s" },
          { name: "Apertura", value: "f/1.8" },
          { name: "ISO", value: "100" },
          { name: "Distancia focal", value: "6.7 mm" },
          { name: "Focal en 35 mm", value: "24 mm" },
          { name: "Flash", value: "No se disparó (apagado)" },
          { name: "Compensación de exposición", value: "0 EV" },
        ],
      },
      {
        group: "date",
        rows: [
          { name: "Tomada", value: "1 may 2024, 9:03:22 a.m. (UTC-05:00)" },
          { name: "Modificada", value: "1 may 2024, 9:10:00 a.m." },
        ],
      },
      {
        group: "place",
        rows: [
          { name: "Coordenadas", value: "12.0464° S, 77.0428° O" },
          { name: "Altitud", value: "154 m" },
          { name: "Precisión", value: "±5 m" },
        ],
      },
      {
        group: "other",
        rows: [
          { name: "Orientación", value: "Girada 90° a la derecha", kept: true },
          { name: "Resolución", value: "72 ppp" },
          { name: "Versión EXIF", value: "2.32" },
        ],
      },
    ]);
  });

  it("writes exposure, light and flash the way photographers read them", () => {
    const shot = photo([
      tag("exif", 0x829a, { ratios: [[13, 10]] }),
      tag("exif", 0x8822, { numbers: [3] }),
      tag("exif", 0x9201, { ratios: [[6, 1]] }),
      tag("exif", 0x9202, { ratios: [[2, 1]] }),
      tag("exif", 0x9204, { ratios: [[-2, 3]] }),
      tag("exif", 0x9206, { ratios: [[0xffffffff, 1]] }),
      tag("exif", 0x9207, { numbers: [5] }),
      tag("exif", 0x9208, { numbers: [21] }),
      tag("exif", 0x9209, { numbers: [89] }),
      tag("exif", 0xa403, { numbers: [0] }),
      tag("exif", 0xa404, { ratios: [[0, 1]] }),
      tag("exif", 0xa408, { numbers: [2] }),
    ]);
    expect(plain(describeMetadata(shot, english, "en-US"))[0].rows).toEqual([
      { name: "Exposure time", value: "1.3 s" },
      { name: "Flash", value: "Fired (auto, red-eye reduction)" },
      { name: "Exposure compensation", value: "-0.7 EV" },
      { name: "Exposure program", value: "Aperture priority" },
      { name: "Metering mode", value: "Matrix" },
      { name: "White balance", value: "Auto" },
      { name: "Light source", value: "Standard light D65" },
      { name: "Shutter speed", value: "1/64 s" },
      { name: "Aperture value", value: "f/2" },
      { name: "Subject distance", value: "∞" },
      { name: "Digital zoom", value: "No" },
      { name: "Contrast", value: "High" },
    ]);
  });

  it("reads the GPS clock, speed and direction", () => {
    const trip = photo([
      tag("gps", 0x07, { ratios: [[14, 1], [3, 1], [2250, 100]] }),
      tag("gps", 0x0c, { text: "K" }),
      tag("gps", 0x0d, { ratios: [[36, 1]] }),
      tag("gps", 0x10, { text: "T" }),
      tag("gps", 0x11, { ratios: [[12825, 100]] }),
      tag("gps", 0x1d, { text: "2024:05:01" }),
    ]);
    expect(plain(describeMetadata(trip, english, "en-US"))).toEqual([
      { group: "date", rows: [{ name: "GPS time", value: "May 1, 2024, 2:03:22 PM UTC" }] },
      {
        group: "place",
        rows: [
          { name: "Camera direction", value: "128.3°" },
          { name: "Speed", value: "36 km/h" },
        ],
      },
    ]);
  });

  it("keeps GPS bookkeeping out of the location group", () => {
    const empty = photo([tag("gps", 0x00, { numbers: [2, 2, 0, 0] }), tag("gps", 0x12, { text: "WGS-84" })]);
    expect(describeMetadata(empty, english, "en-US")).toEqual([
      {
        group: "other",
        rows: [
          { name: "GPS version", value: "2.2.0.0" },
          { name: "Datum", value: "WGS-84" },
        ],
      },
    ]);
  });

  it("shows author, unknown tags, the thumbnail and the other blocks", () => {
    const signed = photo(
      [
        tag("image", 0x013b, { text: "Ana Pérez" }),
        tag("image", 0x9c9d, { text: "Ana Pérez" }),
        tag("image", 0x8298, { text: "© 2024 Ana Pérez" }),
        tag("exif", 0x927c, { bytes: 2048 }),
        tag("exif", 0x9999, { numbers: [1, 2] }),
        tag("thumbnail", 0x0103, { numbers: [6] }),
        tag("thumbnail", 0x0202, { numbers: [8192] }),
      ],
      [
        { kind: "xmp", size: 3000 },
        { kind: "iptc", size: 120 },
        { kind: "comment", text: "Casa de la abuela", size: 17 },
        { kind: "text", key: "Creation Time", text: "2024-05-01", size: 24 },
        { kind: "text", key: "parameters", text: "", size: 900 },
        { kind: "trailer", size: 4 },
      ],
    );
    expect(plain(describeMetadata(signed, english, "en-US"))).toEqual([
      { group: "date", rows: [{ name: "Created", value: "2024-05-01" }] },
      {
        group: "author",
        rows: [
          { name: "Author", value: "Ana Pérez" },
          { name: "Copyright", value: "© 2024 Ana Pérez" },
          { name: "IPTC data", value: "120 B" },
          { name: "Comment", value: "Casa de la abuela" },
        ],
      },
      {
        group: "other",
        rows: [
          { name: "Maker notes", value: "2 KB" },
          { name: "Thumbnail", value: "8 KB" },
          { name: "Tag 0x9999", value: "1 2" },
          { name: "XMP data", value: "2.9 KB" },
          { name: "parameters", value: "900 B" },
          { name: "Data after the image", value: "4 B" },
        ],
      },
    ]);
  });

  it("skips empty texts and gives nothing for a clean photo", () => {
    expect(describeMetadata(photo([tag("image", 0x010e, { text: "" })]), spanish, "es-419")).toEqual([]);
    expect(describeMetadata(photo([]), spanish, "es-419")).toEqual([]);
  });
});

describe("removal", () => {
  it("lists what goes and says when the orientation stays", () => {
    const sections = describeMetadata(phone, spanish, "es-419");
    expect(removedCount(sections)).toBe(19);
    expect(removal([sections, []])).toEqual({ groups: ["camera", "shot", "date", "place", "other"], keeps: true });
    expect(removal([describeMetadata(photo([tag("image", 0x0112, { numbers: [1] })]), spanish, "es-419")])).toEqual({
      groups: ["other"],
      keeps: false,
    });
  });
});
