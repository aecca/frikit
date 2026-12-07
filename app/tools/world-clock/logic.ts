import type { Lang } from "~/lib/paths";
import { cityAliases, cityNames, countryZones, legacyNames } from "./zones";

export const defaultZones = ["America/Lima", "America/Mexico_City", "America/Sao_Paulo", "Europe/Madrid", "America/New_York"];

const hour = 3600000;
const day = 86400000;

const zoneOrder = Object.values(countryZones).flat();

const zoneRank = new Map(zoneOrder.map((zone, index) => [zone, index]));

const zoneCountry = new Map(Object.entries(countryZones).flatMap(([country, zones]) => zones.map((zone) => [zone, country] as const)));

export function canonicalZone(zone: string): string | null {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: zone }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

function keyOf(zone: string, canonical: string) {
  return legacyNames[canonical] ?? legacyNames[zone] ?? canonical;
}

export function zoneKey(zone: string) {
  return keyOf(zone, canonicalZone(zone) ?? zone);
}

export function countryOf(zone: string) {
  return zoneCountry.get(zoneKey(zone)) ?? zoneCountry.get(zone) ?? null;
}

function lastSegment(zone: string) {
  return (zone.split("/").pop() ?? zone).replaceAll("_", " ");
}

function cityOf(key: string, lang: Lang) {
  return cityNames[key]?.[lang] ?? lastSegment(key);
}

export function cityName(zone: string, lang: Lang) {
  return cityOf(zoneKey(zone), lang);
}

export function flagOf(country: string | null) {
  if (!country || !/^[A-Z]{2}$/.test(country)) return "";
  return String.fromCodePoint(...[...country].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 65));
}

export type Wall = { date: string; hour: number; minute: number; offset: number };

const partFormats = new Map<string, Intl.DateTimeFormat>();

function partFormat(zone: string) {
  let format = partFormats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    partFormats.set(zone, format);
  }
  return format;
}

const pad = (value: number) => String(value).padStart(2, "0");

export function wallTime(instant: number, zone: string): Wall {
  const parts = partFormat(zone).formatToParts(new Date(instant));
  const read = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  const year = read("year");
  const month = read("month");
  const date = read("day");
  const hours = read("hour") % 24;
  const minutes = read("minute");
  const local = Date.UTC(year, month - 1, date, hours, minutes);
  return {
    date: `${String(year).padStart(4, "0")}-${pad(month)}-${pad(date)}`,
    hour: hours,
    minute: minutes,
    offset: Math.round((local - Math.floor(instant / 60000) * 60000) / 60000),
  };
}

export function utcLabel(offset: number) {
  if (offset === 0) return "UTC";
  const size = Math.abs(offset);
  const minutes = size % 60;
  return `UTC${offset < 0 ? "−" : "+"}${Math.floor(size / 60)}${minutes ? `:${pad(minutes)}` : ""}`;
}

export function addDays(date: string, days: number) {
  const [year, month, dayOfMonth] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, dayOfMonth + days)).toISOString().slice(0, 10);
}

function dayShift(date: string, reference: string) {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${reference}T00:00:00Z`)) / day);
}

export function zonedInstant(date: string, hours: number, minutes: number, zone: string) {
  const [year, month, dayOfMonth] = date.split("-").map(Number);
  const local = Date.UTC(year, month - 1, dayOfMonth, hours, minutes);
  const offsets = [...new Set([wallTime(local - day, zone).offset, wallTime(local + day, zone).offset])];
  const matches = offsets
    .map((offset) => local - offset * 60000)
    .filter((instant) => {
      const wall = wallTime(instant, zone);
      return wall.date === date && wall.hour === hours && wall.minute === minutes;
    });
  return matches.length > 0 ? Math.min(...matches) : local - Math.min(...offsets) * 60000;
}

export function hourColumns(date: string, zone: string) {
  const start = zonedInstant(date, 0, 0, zone);
  const end = zonedInstant(addDays(date, 1), 0, 0, zone);
  const columns: number[] = [];
  for (let instant = start; instant < end; instant += hour) columns.push(instant);
  return columns;
}

export function columnAt(columns: number[], instant: number) {
  const index = columns.findLastIndex((start) => start <= instant);
  return index >= 0 && instant < columns[index] + hour ? index : -1;
}

export type Cell = { instant: number; hour: number; minute: number; shift: number; work: boolean };

export function rowCells(columns: number[], zone: string, date: string): Cell[] {
  return columns.map((instant) => {
    const wall = wallTime(instant, zone);
    return { instant, hour: wall.hour, minute: wall.minute, shift: dayShift(wall.date, date), work: wall.hour >= 9 && wall.hour < 18 };
  });
}

export function sharedHours(rows: Cell[][]) {
  return (rows[0] ?? []).map((_, index) => rows.every((cells) => cells[index]?.work));
}

export type Place = { zone: string; label: string; country: string | null };

export function invitation(places: Place[], start: number, minutes: number, locale: string) {
  const end = start + minutes * 60000;
  return places
    .map((place) => {
      const date = new Intl.DateTimeFormat(locale, { timeZone: place.zone, weekday: "short", day: "numeric", month: "short", year: "numeric" });
      const shortDate = new Intl.DateTimeFormat(locale, { timeZone: place.zone, weekday: "short", day: "numeric", month: "short" });
      const time = new Intl.DateTimeFormat(locale, { timeZone: place.zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
      const first = wallTime(start, place.zone);
      const last = wallTime(end, place.zone);
      const flag = flagOf(place.country);
      const endDate = last.date === first.date ? "" : ` (${shortDate.format(end)})`;
      return `${flag ? `${flag} ` : ""}${place.label}: ${date.format(start)}, ${time.format(start)}–${time.format(end)}${endDate} (${utcLabel(first.offset)})`;
    })
    .join("\n");
}

function icsStamp(instant: number) {
  return new Date(instant).toISOString().replace(/\.\d{3}Z$/, "Z").replace(/[-:]/g, "");
}

function icsText(text: string) {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

const encoder = new TextEncoder();

function foldLine(line: string) {
  const pieces: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > (pieces.length === 0 ? 75 : 74)) {
      pieces.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += bytes;
  }
  pieces.push(current);
  return pieces.join("\r\n ");
}

export function meetingIcs(event: { start: number; minutes: number; title: string; description: string; uid: string; stamp: number }) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//frikit//world-clock//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `DTSTAMP:${icsStamp(event.stamp)}`,
    `DTSTART:${icsStamp(event.start)}`,
    `DTEND:${icsStamp(event.start + event.minutes * 60000)}`,
    `SUMMARY:${icsText(event.title)}`,
    `DESCRIPTION:${icsText(event.description)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

export type ZoneOption = {
  zone: string;
  city: string;
  country: string | null;
  countryName: string;
  terms: string[];
  aliases: string[];
  order: number;
};

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[_/.,-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function zoneOptions(lang: Lang, locale: string): ZoneOption[] {
  const zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : zoneOrder;
  const regions = new Intl.DisplayNames([locale], { type: "region" });
  const englishRegions = new Intl.DisplayNames(["en"], { type: "region" });
  const seen = new Set<string>();
  const options: ZoneOption[] = [];
  for (const zone of zones) {
    const canonical = canonicalZone(zone);
    if (!canonical) continue;
    const key = keyOf(zone, canonical);
    if (seen.has(key)) continue;
    seen.add(key);
    const city = cityOf(key, lang);
    const country = zoneCountry.get(key) ?? null;
    const countryName = country ? (regions.of(country) ?? country) : "";
    const terms = [city, lastSegment(key), key, countryName, country ? (englishRegions.of(country) ?? "") : "", country ?? ""];
    options.push({
      zone,
      city,
      country,
      countryName,
      terms: terms.map(plain),
      aliases: cityAliases[key] ?? [],
      order: zoneRank.get(key) ?? zoneOrder.length,
    });
  }
  return options;
}

export type ZoneMatch = { option: ZoneOption; alias: string | null };

const connectors = new Set(["de", "del", "da", "do", "das", "dos", "of", "the"]);

function namedWith(tokens: string[], name: string, place: string) {
  const own = name.split(" ");
  const pool = [...own, ...place.split(" ")];
  return tokens.some((token) => own.some((word) => word.startsWith(token))) && tokens.every((token) => pool.some((word) => word.startsWith(token)));
}

const nameScores = [0, 2, 3] as const;

const countryScores = [1, 4, 5] as const;

const idScores = [6, 7, 8] as const;

function rank(text: string, needle: string, scores: readonly number[]) {
  if (text.startsWith(needle)) return scores[0];
  if (text.split(" ").some((word) => word.startsWith(needle))) return scores[1];
  return text.includes(needle) ? scores[2] : Number.POSITIVE_INFINITY;
}

export function searchZones(options: ZoneOption[], query: string, limit = 40): ZoneMatch[] {
  const needle = plain(query);
  if (!needle) return [];
  const tokens = needle.split(" ").filter((word) => !connectors.has(word));
  const found: { match: ZoneMatch; score: number }[] = [];
  for (const option of options) {
    const [city, english, id, countryName, englishCountry, code] = option.terms;
    let score = Math.min(rank(city, needle, nameScores), rank(english, needle, nameScores));
    let alias: string | null = null;
    for (const name of option.aliases) {
      const aliasScore = rank(plain(name), needle, nameScores);
      if (aliasScore < score) {
        score = aliasScore;
        alias = name;
      }
    }
    if (score > 1 && tokens.length > 1) {
      const place = `${countryName} ${englishCountry}`;
      const named = option.aliases.find((name) => namedWith(tokens, plain(name), place));
      if (namedWith(tokens, city, place) || namedWith(tokens, english, place)) {
        score = 1;
        alias = null;
      } else if (named) {
        score = 1;
        alias = named;
      }
    }
    const countryScore =
      needle === countryName || needle === englishCountry
        ? -1
        : needle === code
          ? countryScores[0]
          : Math.min(rank(countryName, needle, countryScores), rank(englishCountry, needle, countryScores));
    if (countryScore < score) {
      score = countryScore;
      alias = null;
    }
    const idScore = rank(id, needle, idScores);
    if (idScore < score) {
      score = idScore;
      alias = null;
    }
    if (Number.isFinite(score)) found.push({ match: { option, alias }, score });
  }
  found.sort((a, b) => a.score - b.score || a.match.option.order - b.match.option.order);
  return found.slice(0, limit).map((item) => item.match);
}
