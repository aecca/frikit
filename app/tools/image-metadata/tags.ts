import type { Messages } from "~/i18n/es";
import { formatBytes } from "~/lib/files";
import { type ExifValue, type Metadata, type MetadataBlock, parseExifDate } from "~/lib/metadata";
import { placeText } from "./logic";

type Texts = Messages["tools"]["image-metadata"];
type Values = Texts["values"];
type Name = keyof Texts["tags"];
type Context = { texts: Texts; locale: string };
type Found = (ExifValue | undefined)[];
type Format = (found: Found, context: Context) => string | undefined;
type Spec = { group: Group; name: Name; keys: string[]; format?: Format; kept?: (found: Found) => boolean };

export type Group = keyof Texts["groups"];
export type Row = { name: string; value: string; kept?: boolean };
export type Section = { group: Group; rows: Row[] };

export const groups: Group[] = ["camera", "shot", "date", "place", "author", "other"];

const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();
const fractions = [undefined, 1, 2, 3] as const;
const channels = ["", "Y", "Cb", "Cr", "R", "G", "B"];
const speedUnits = new Map([
  ["K", "km/h"],
  ["M", "mph"],
  ["N", "kn"],
]);
const distanceUnits = new Map([
  ["K", "km"],
  ["M", "mi"],
  ["N", "nmi"],
]);
const lightKeys = new Map<number, keyof Values["lights"]>([
  [0, "unknown"],
  [1, "daylight"],
  [2, "fluorescent"],
  [3, "tungsten"],
  [4, "flash"],
  [9, "fine"],
  [10, "cloudy"],
  [11, "shade"],
  [12, "fluorescent"],
  [13, "fluorescent"],
  [14, "fluorescent"],
  [15, "fluorescent"],
  [16, "fluorescent"],
  [24, "tungsten"],
]);
const illuminants = new Map([
  [17, "A"],
  [18, "B"],
  [19, "C"],
  [20, "D55"],
  [21, "D65"],
  [22, "D75"],
  [23, "D50"],
]);
const pngNames = new Map<string, [Group, Name]>([
  ["Title", ["author", "title"]],
  ["Author", ["author", "artist"]],
  ["Description", ["author", "description"]],
  ["Copyright", ["author", "copyright"]],
  ["Comment", ["author", "comment"]],
  ["Software", ["camera", "software"]],
  ["Source", ["camera", "device"]],
  ["Creation Time", ["date", "created"]],
]);

function number(value: number, locale: string, digits = 2) {
  const key = `${locale}:${digits}`;
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(locale, { maximumFractionDigits: digits, useGrouping: false });
    numberFormats.set(key, format);
  }
  return format.format(value);
}

function dateFormat(locale: string, digits: number) {
  const key = `${locale}:${digits}`;
  let format = dateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      fractionalSecondDigits: fractions[digits],
      timeZone: "UTC",
    });
    dateFormats.set(key, format);
  }
  return format;
}

function textOf(value: ExifValue | undefined) {
  return value && "text" in value ? value.text : undefined;
}

function numbersOf(value: ExifValue | undefined): number[] {
  if (!value) return [];
  if ("numbers" in value) return value.numbers;
  if ("ratios" in value) return value.ratios.map(([top, bottom]) => (bottom === 0 ? Number.NaN : top / bottom));
  return [];
}

function numberOf(value: ExifValue | undefined) {
  const [first] = numbersOf(value);
  return Number.isFinite(first) ? first : undefined;
}

function pad(value: number) {
  return String(Math.floor(value)).padStart(2, "0");
}

function hex(tag: number) {
  return `0x${tag.toString(16).toUpperCase().padStart(4, "0")}`;
}

const plain: Format = ([value], { locale }) => {
  if (!value) return undefined;
  if ("text" in value) return value.text;
  if ("bytes" in value) return formatBytes(value.bytes, locale);
  return numbersOf(value)
    .filter(Number.isFinite)
    .map((item) => number(item, locale, 4))
    .join(" ");
};

function measured(unit: string, digits = 1): Format {
  return ([value], { locale }) => {
    const amount = numberOf(value);
    return amount === undefined ? undefined : `${number(amount, locale, digits)} ${unit}`;
  };
}

function choice(list: (values: Values) => readonly string[], first = 0): Format {
  return (found, context) => {
    const index = numberOf(found[0]);
    return (index === undefined ? undefined : list(context.texts.values)[index - first]) ?? plain(found, context);
  };
}

function seconds(time: number, locale: string) {
  return time > 0 && time < 0.25001 ? `1/${Math.round(1 / time)} s` : `${number(time, locale, 1)} s`;
}

function stop(value: number, locale: string) {
  return `f/${number(value, locale, 1)}`;
}

const firstNumber: Format = ([value], { locale }) => {
  const amount = numberOf(value);
  return amount === undefined ? undefined : number(amount, locale);
};

const exposure: Format = ([value], { locale }) => {
  const time = numberOf(value);
  return time === undefined ? undefined : seconds(time, locale);
};

const shutter: Format = ([value], { locale }) => {
  const apex = numberOf(value);
  return apex === undefined ? undefined : seconds(2 ** -apex, locale);
};

const fNumber: Format = ([value], { locale }) => {
  const ratio = numberOf(value);
  return ratio === undefined || ratio <= 0 ? undefined : stop(ratio, locale);
};

const apexAperture: Format = ([value], { locale }) => {
  const apex = numberOf(value);
  return apex === undefined ? undefined : stop(2 ** (apex / 2), locale);
};

const bias: Format = ([value], { locale }) => {
  const ev = numberOf(value);
  return ev === undefined ? undefined : `${ev > 0 ? "+" : ""}${number(ev, locale, 1)} EV`;
};

const distance: Format = ([value], { locale }) => {
  if (value && "ratios" in value && value.ratios[0]?.[0] === 0xffffffff) return "∞";
  const meters = numberOf(value);
  return meters === undefined ? undefined : `${number(meters, locale)} m`;
};

const zoom: Format = ([value], { texts, locale }) => {
  const ratio = numberOf(value);
  if (ratio === undefined) return undefined;
  return ratio === 0 ? texts.values.no : `${number(ratio, locale)}×`;
};

const flash: Format = ([value], { texts }) => {
  const bits = numberOf(value);
  if (bits === undefined) return undefined;
  const words = texts.values.flash;
  if (bits & 0x20) return words.none;
  const mode = (bits >> 3) & 3;
  const details = [
    mode === 1 ? words.on : mode === 2 ? words.off : mode === 3 ? words.auto : undefined,
    bits & 0x40 ? words.redEye : undefined,
  ].filter((word) => word !== undefined);
  const base = bits & 1 ? words.fired : words.notFired;
  return details.length > 0 ? `${base} (${details.join(", ")})` : base;
};

const metering: Format = (found, context) =>
  numberOf(found[0]) === 255 ? context.texts.values.other : choice((values) => values.metering)(found, context);

const light: Format = (found, context) => {
  const code = numberOf(found[0]);
  if (code === undefined) return undefined;
  const words = context.texts.values.lights;
  if (code === 255) return context.texts.values.other;
  const key = lightKeys.get(code);
  if (key) return words[key];
  const illuminant = illuminants.get(code);
  return illuminant ? `${words.standard} ${illuminant}` : plain(found, context);
};

const yesNo: Format = (found, context) => {
  const code = numberOf(found[0]);
  if (code === 0) return context.texts.values.no;
  return code === 1 ? context.texts.values.yes : plain(found, context);
};

const composite: Format = (found, context) => {
  const code = numberOf(found[0]);
  if (code === 1) return context.texts.values.no;
  return code === 2 || code === 3 ? context.texts.values.yes : plain(found, context);
};

const lens: Format = (found, context) => {
  const [short, long, wide, narrow] = numbersOf(found[0]);
  if (!short) return plain(found, context);
  const { locale } = context;
  const focal = long && long !== short ? `${number(short, locale, 1)}–${number(long, locale, 1)} mm` : `${number(short, locale, 1)} mm`;
  if (!wide) return focal;
  return narrow && narrow !== wide ? `${focal} f/${number(wide, locale, 1)}–${number(narrow, locale, 1)}` : `${focal} ${stop(wide, locale)}`;
};

const version: Format = (found, context) => {
  const match = textOf(found[0])?.match(/^(\d{2})(\d)(\d)$/);
  if (!match) return plain(found, context);
  return `${Number(match[1])}.${match[2]}${match[3] === "0" ? "" : match[3]}`;
};

const dotted: Format = ([value]) => numbersOf(value).join(".") || undefined;

const components: Format = ([value]) =>
  numbersOf(value)
    .map((code) => channels[code] ?? "")
    .join("") || undefined;

const colorSpace: Format = (found, context) => {
  const code = numberOf(found[0]);
  if (code === 1) return "sRGB";
  if (code === 2) return "Adobe RGB";
  return code === 0xffff ? context.texts.values.uncalibrated : plain(found, context);
};

const resolution: Format = ([across, down, unit], { texts, locale }) => {
  const x = numberOf(across);
  if (x === undefined) return undefined;
  const y = numberOf(down);
  const amount = y === undefined || y === x ? number(x, locale) : `${number(x, locale)} × ${number(y, locale)}`;
  const code = numberOf(unit) ?? 2;
  const suffix = code === 2 ? texts.values.units.inch : code === 3 ? texts.values.units.cm : undefined;
  return suffix ? `${amount} ${suffix}` : amount;
};

const dimensions: Format = ([across, down], context) => {
  const width = numberOf(across);
  const height = numberOf(down);
  if (width === undefined || height === undefined) return plain([across ?? down], context);
  return `${number(width, context.locale, 0)} × ${number(height, context.locale, 0)} px`;
};

const moment: Format = ([date, offset, fraction], { locale }) => {
  const text = textOf(date);
  const time = parseExifDate(text);
  if (time === undefined) return text;
  const digits = textOf(fraction)?.match(/^\d{1,3}/)?.[0] ?? "";
  const shown = dateFormat(locale, digits.length).format(time + (digits ? Number(digits.padEnd(3, "0")) : 0));
  const zone = textOf(offset);
  return zone && /^[+-]\d{2}:\d{2}$/.test(zone) ? `${shown} (UTC${zone})` : shown;
};

const gpsMoment: Format = ([day, clock], { locale }) => {
  const date = textOf(day);
  const [hours = Number.NaN, minutes = 0, secs = 0] = numbersOf(clock);
  if (!Number.isFinite(hours + minutes + secs)) return date;
  const time = `${pad(hours)}:${pad(minutes)}:${pad(secs)}`;
  if (!date) return `${time} UTC`;
  const parsed = parseExifDate(`${date} ${time}`);
  return parsed === undefined ? date : `${dateFormat(locale, 0).format(parsed)} UTC`;
};

function degrees(value: ExifValue | undefined, ref: ExifValue | undefined, negative: string) {
  const [whole = Number.NaN, minutes = 0, secs = 0] = numbersOf(value);
  const total = Math.abs(whole) + minutes / 60 + secs / 3600;
  if (!Number.isFinite(total)) return undefined;
  return textOf(ref)?.toUpperCase().startsWith(negative) || whole < 0 ? -total : total;
}

const coordinates: Format = ([latitudeRef, latitude, longitudeRef, longitude], { texts, locale }) => {
  const north = degrees(latitude, latitudeRef, "S");
  const east = degrees(longitude, longitudeRef, "W");
  if (north === undefined || east === undefined) return undefined;
  return placeText({ latitude: north, longitude: east }, texts.directions, locale);
};

const altitude: Format = ([ref, value], { locale }) => {
  const meters = numberOf(value);
  if (meters === undefined) return undefined;
  return `${number(numberOf(ref) === 1 ? -meters : meters, locale, 1)} m`;
};

const angle: Format = ([, value], { locale }) => {
  const amount = numberOf(value);
  return amount === undefined ? undefined : `${number(amount, locale, 1)}°`;
};

function withUnit(units: Map<string, string>, fallback: string): Format {
  return ([ref, value], { locale }) => {
    const amount = numberOf(value);
    if (amount === undefined) return undefined;
    return `${number(amount, locale, 1)} ${units.get(textOf(ref)?.toUpperCase() ?? "") ?? fallback}`;
  };
}

const accuracy: Format = ([value], { locale }) => {
  const meters = numberOf(value);
  return meters === undefined ? undefined : `±${number(meters, locale, 1)} m`;
};

function turned(found: Found) {
  const code = numberOf(found[0]);
  return code !== undefined && code !== 1;
}

const image = (tag: number) => `image:${tag}`;
const exif = (tag: number) => `exif:${tag}`;
const gps = (tag: number) => `gps:${tag}`;
const interop = (tag: number) => `interop:${tag}`;
const millimeters = measured("mm");

const specs: Spec[] = [
  { group: "camera", name: "make", keys: [image(0x010f)] },
  { group: "camera", name: "model", keys: [image(0x0110)] },
  { group: "camera", name: "lensMake", keys: [exif(0xa433)] },
  { group: "camera", name: "lensModel", keys: [exif(0xa434)] },
  { group: "camera", name: "lensSpec", keys: [exif(0xa432)], format: lens },
  { group: "camera", name: "bodySerial", keys: [exif(0xa431)] },
  { group: "camera", name: "lensSerial", keys: [exif(0xa435)] },
  { group: "camera", name: "software", keys: [image(0x0131)] },
  { group: "camera", name: "device", keys: [image(0x013c)] },
  { group: "shot", name: "exposureTime", keys: [exif(0x829a)], format: exposure },
  { group: "shot", name: "fNumber", keys: [exif(0x829d)], format: fNumber },
  { group: "shot", name: "iso", keys: [exif(0x8827)], format: firstNumber },
  { group: "shot", name: "focalLength", keys: [exif(0x920a)], format: millimeters },
  { group: "shot", name: "focal35", keys: [exif(0xa405)], format: millimeters },
  { group: "shot", name: "flash", keys: [exif(0x9209)], format: flash },
  { group: "shot", name: "exposureBias", keys: [exif(0x9204)], format: bias },
  { group: "shot", name: "exposureProgram", keys: [exif(0x8822)], format: choice((values) => values.programs) },
  { group: "shot", name: "exposureMode", keys: [exif(0xa402)], format: choice((values) => values.modes) },
  { group: "shot", name: "metering", keys: [exif(0x9207)], format: metering },
  { group: "shot", name: "whiteBalance", keys: [exif(0xa403)], format: choice((values) => values.balances) },
  { group: "shot", name: "lightSource", keys: [exif(0x9208)], format: light },
  { group: "shot", name: "sceneMode", keys: [exif(0xa406)], format: choice((values) => values.scenes) },
  { group: "shot", name: "shutterSpeed", keys: [exif(0x9201)], format: shutter },
  { group: "shot", name: "aperture", keys: [exif(0x9202)], format: apexAperture },
  { group: "shot", name: "maxAperture", keys: [exif(0x9205)], format: apexAperture },
  { group: "shot", name: "brightness", keys: [exif(0x9203)], format: measured("EV", 2) },
  { group: "shot", name: "subjectDistance", keys: [exif(0x9206)], format: distance },
  { group: "shot", name: "distanceRange", keys: [exif(0xa40c)], format: choice((values) => values.ranges) },
  { group: "shot", name: "subjectArea", keys: [exif(0x9214)] },
  { group: "shot", name: "digitalZoom", keys: [exif(0xa404)], format: zoom },
  { group: "shot", name: "contrast", keys: [exif(0xa408)], format: choice((values) => values.levels) },
  { group: "shot", name: "saturation", keys: [exif(0xa409)], format: choice((values) => values.levels) },
  { group: "shot", name: "sharpness", keys: [exif(0xa40a)], format: choice((values) => values.levels) },
  { group: "shot", name: "gain", keys: [exif(0xa407)] },
  { group: "shot", name: "sensing", keys: [exif(0xa217)] },
  { group: "shot", name: "sceneType", keys: [exif(0xa301)] },
  { group: "shot", name: "rendering", keys: [exif(0xa401)] },
  { group: "shot", name: "composite", keys: [exif(0xa460)], format: composite },
  { group: "shot", name: "sensitivityType", keys: [exif(0x8830)] },
  { group: "shot", name: "recommendedIndex", keys: [exif(0x8832)] },
  { group: "shot", name: "exposureIndex", keys: [exif(0xa215)], format: firstNumber },
  { group: "shot", name: "focalPlane", keys: [exif(0xa20e), exif(0xa20f), exif(0xa210)], format: resolution },
  { group: "date", name: "taken", keys: [exif(0x9003), exif(0x9011), exif(0x9291)], format: moment },
  { group: "date", name: "digitized", keys: [exif(0x9004), exif(0x9012), exif(0x9292)], format: moment },
  { group: "date", name: "modified", keys: [image(0x0132), exif(0x9010), exif(0x9290)], format: moment },
  { group: "date", name: "gpsTime", keys: [gps(0x1d), gps(0x07)], format: gpsMoment },
  { group: "place", name: "coordinates", keys: [gps(0x01), gps(0x02), gps(0x03), gps(0x04)], format: coordinates },
  { group: "place", name: "altitude", keys: [gps(0x05), gps(0x06)], format: altitude },
  { group: "place", name: "direction", keys: [gps(0x10), gps(0x11)], format: angle },
  { group: "place", name: "track", keys: [gps(0x0e), gps(0x0f)], format: angle },
  { group: "place", name: "speed", keys: [gps(0x0c), gps(0x0d)], format: withUnit(speedUnits, "km/h") },
  { group: "place", name: "accuracy", keys: [gps(0x1f)], format: accuracy },
  { group: "place", name: "destination", keys: [gps(0x13), gps(0x14), gps(0x15), gps(0x16)], format: coordinates },
  { group: "place", name: "bearing", keys: [gps(0x17), gps(0x18)], format: angle },
  { group: "place", name: "distance", keys: [gps(0x19), gps(0x1a)], format: withUnit(distanceUnits, "km") },
  { group: "place", name: "area", keys: [gps(0x1c)] },
  { group: "author", name: "artist", keys: [image(0x013b)] },
  { group: "author", name: "artist", keys: [image(0x9c9d)] },
  { group: "author", name: "copyright", keys: [image(0x8298)] },
  { group: "author", name: "owner", keys: [exif(0xa430)] },
  { group: "author", name: "title", keys: [image(0x9c9b)] },
  { group: "author", name: "description", keys: [image(0x010e)] },
  { group: "author", name: "subject", keys: [image(0x9c9f)] },
  { group: "author", name: "comment", keys: [exif(0x9286)] },
  { group: "author", name: "comment", keys: [image(0x9c9c)] },
  { group: "author", name: "keywords", keys: [image(0x9c9e)] },
  { group: "other", name: "orientation", keys: [image(0x0112)], format: choice((values) => values.orientations, 1), kept: turned },
  { group: "other", name: "dimensions", keys: [exif(0xa002), exif(0xa003)], format: dimensions },
  { group: "other", name: "dimensions", keys: [image(0x0100), image(0x0101)], format: dimensions },
  { group: "other", name: "tiles", keys: [image(0x0142), image(0x0143)], format: dimensions },
  { group: "other", name: "resolution", keys: [image(0x011a), image(0x011b), image(0x0128)], format: resolution },
  { group: "other", name: "colorSpace", keys: [exif(0xa001)], format: colorSpace },
  { group: "other", name: "components", keys: [exif(0x9101)], format: components },
  { group: "other", name: "bitsPerPixel", keys: [exif(0x9102)], format: firstNumber },
  { group: "other", name: "positioning", keys: [image(0x0213)], format: choice((values) => values.positions, 1) },
  { group: "other", name: "exifVersion", keys: [exif(0x9000)], format: version },
  { group: "other", name: "flashpixVersion", keys: [exif(0xa000)], format: version },
  { group: "other", name: "interopIndex", keys: [interop(0x0001)] },
  { group: "other", name: "interopVersion", keys: [interop(0x0002)], format: version },
  { group: "other", name: "uniqueId", keys: [exif(0xa420)] },
  { group: "other", name: "rating", keys: [image(0x4746)] },
  { group: "other", name: "fileSource", keys: [exif(0xa300)] },
  { group: "other", name: "gamma", keys: [exif(0xa500)], format: firstNumber },
  { group: "other", name: "makerNote", keys: [exif(0x927c)] },
  { group: "other", name: "printIm", keys: [image(0xc4a5)] },
  { group: "other", name: "padding", keys: [image(0xea1c)] },
  { group: "other", name: "padding", keys: [exif(0xea1c)] },
  { group: "other", name: "gpsVersion", keys: [gps(0x00)], format: dotted },
  { group: "other", name: "gpsMethod", keys: [gps(0x1b)] },
  { group: "other", name: "datum", keys: [gps(0x12)] },
  { group: "other", name: "gpsStatus", keys: [gps(0x09)] },
  { group: "other", name: "gpsMeasure", keys: [gps(0x0a)] },
  { group: "other", name: "gpsDop", keys: [gps(0x0b)], format: firstNumber },
  { group: "other", name: "satellites", keys: [gps(0x08)] },
  { group: "other", name: "differential", keys: [gps(0x1e)], format: yesNo },
];

function blockRow(block: MetadataBlock, { texts, locale }: Context): [Group, string, string | undefined] {
  if (block.kind === "time") {
    return ["date", texts.tags.modified, block.time === undefined ? undefined : dateFormat(locale, 0).format(block.time)];
  }
  const size = formatBytes(block.size, locale);
  if (block.kind === "comment") return ["author", texts.tags.comment, block.text || size];
  if (block.kind === "text") {
    const [group, name] = pngNames.get(block.key) ?? ["other", undefined];
    return [group, name ? texts.tags[name] : block.key || texts.tags.block, block.text || size];
  }
  if (block.kind === "iptc") return ["author", texts.tags.iptc, size];
  if (block.kind === "xmp") return ["other", texts.tags.xmp, size];
  if (block.kind === "mpf") return ["other", texts.tags.extraImages, size];
  return ["other", block.kind === "trailer" ? texts.tags.trailer : texts.tags.block, size];
}

export function describeMetadata(metadata: Metadata, texts: Texts, locale: string): Section[] {
  const context = { texts, locale };
  const found = new Map(metadata.tags.map(({ directory, tag, value }) => [`${directory}:${tag}`, value]));
  const rows = new Map<Group, Row[]>();
  const seen = new Set<string>();

  function add(group: Group, name: string, value: string | undefined, kept = false) {
    const key = `${group}\n${name}\n${value}`;
    if (!value || seen.has(key)) return;
    seen.add(key);
    const row = kept ? { name, value, kept } : { name, value };
    const list = rows.get(group);
    if (list) list.push(row);
    else rows.set(group, [row]);
  }

  for (const spec of specs) {
    const values = spec.keys.map((key) => found.get(key));
    if (values.every((value) => value === undefined)) continue;
    for (const key of spec.keys) found.delete(key);
    add(spec.group, texts.tags[spec.name], (spec.format ?? plain)(values, context), spec.kept?.(values));
  }

  const thumbnail = metadata.tags.filter((tag) => tag.directory === "thumbnail");
  if (thumbnail.length > 0) {
    const length = numberOf(thumbnail.find((tag) => tag.tag === 0x0202)?.value);
    add("other", texts.tags.thumbnail, length ? formatBytes(length, locale) : texts.values.yes);
  }

  for (const { directory, tag, value } of metadata.tags) {
    const key = `${directory}:${tag}`;
    if (directory === "thumbnail" || !found.has(key)) continue;
    found.delete(key);
    add("other", texts.ui.unknownTag(hex(tag)), plain([value], context));
  }

  for (const block of metadata.blocks) add(...blockRow(block, context));

  return groups.flatMap((group) => {
    const list = rows.get(group);
    return list ? [{ group, rows: list }] : [];
  });
}

export function removedCount(sections: Section[]) {
  return sections.reduce((sum, section) => sum + section.rows.filter((row) => !row.kept).length, 0);
}

export function removal(described: Section[][]) {
  const removed = new Set<Group>();
  let keeps = false;
  for (const section of described.flat()) {
    for (const row of section.rows) {
      if (row.kept) keeps = true;
      else removed.add(section.group);
    }
  }
  return { groups: groups.filter((group) => removed.has(group)), keeps };
}
