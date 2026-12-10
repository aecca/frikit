import { readData } from "~/lib/country-data";
import { parseNumber } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import argentina from "../../../data/ar/holidays.json";
import brazil from "../../../data/br/holidays.json";
import chile from "../../../data/cl/holidays.json";
import colombia from "../../../data/co/holidays.json";
import ecuador from "../../../data/ec/holidays.json";
import mexico from "../../../data/mx/holidays.json";
import peru from "../../../data/pe/holidays.json";
import uruguay from "../../../data/uy/holidays.json";
import { parseIsoDate, weekdayOf, weekdays, yearOf } from "./calendar";
import { calendarOf, type CountryCalendar, type Holiday } from "./holidays";

export const countries = ["ar", "br", "cl", "co", "ec", "mx", "pe", "uy"] as const;

export type Country = (typeof countries)[number];

export const calendars: Record<Country, CountryCalendar> = {
  ar: calendarOf(readData("ar/holidays.json", argentina)),
  br: calendarOf(readData("br/holidays.json", brazil)),
  cl: calendarOf(readData("cl/holidays.json", chile)),
  co: calendarOf(readData("co/holidays.json", colombia)),
  ec: calendarOf(readData("ec/holidays.json", ecuador)),
  mx: calendarOf(readData("mx/holidays.json", mexico)),
  pe: calendarOf(readData("pe/holidays.json", peru)),
  uy: calendarOf(readData("uy/holidays.json", uruguay)),
};

export const yearRange = { min: 1900, max: 2199 };

export const maxCount = 20000;

export type Options = { saturdays: boolean; optional: boolean };

export type Direction = "after" | "before";

export type Skipped = { day: number; kind: "holiday" | "optional"; holidays: Holiday[] };

export type Tally = { total: number; weekend: number; skipped: Skipped[] };

type DaysOff = { holidays: Map<number, Holiday[]>; optional: Map<number, Holiday[]> };

function byDay(entries: Holiday[]) {
  const days = new Map<number, Holiday[]>();
  for (const entry of [...entries].sort((a, b) => a.day - b.day)) {
    days.set(entry.day, [...(days.get(entry.day) ?? []), entry]);
  }
  return days;
}

const cache = new Map<string, DaysOff>();

function daysOff(country: Country, year: number) {
  const key = `${country}:${year}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const calendar = calendars[country];
  const holidays = byDay(calendar.holidays(year));
  const optional = byDay((calendar.optional?.(year) ?? []).filter((entry) => !holidays.has(entry.day)));
  const value = { holidays, optional };
  cache.set(key, value);
  return value;
}

export function holidaysOf(country: Country, year: number) {
  return [...daysOff(country, year).holidays.values()].flat();
}

export function optionalDaysOf(country: Country, year: number) {
  return [...daysOff(country, year).optional.values()].flat();
}

export function hasOptionalDays(country: Country) {
  return calendars[country].optional !== undefined;
}

type Status = { kind: "business" | "weekend" } | { kind: Skipped["kind"]; holidays: Holiday[] };

function classify(country: Country, day: number, options: Options): Status {
  const weekday = weekdayOf(day);
  if (weekday === weekdays.sunday || (weekday === weekdays.saturday && !options.saturdays)) return { kind: "weekend" };
  const { holidays, optional } = daysOff(country, yearOf(day));
  const holiday = holidays.get(day);
  if (holiday) return { kind: "holiday", holidays: holiday };
  const optionalDay = options.optional ? optional.get(day) : undefined;
  if (optionalDay) return { kind: "optional", holidays: optionalDay };
  return { kind: "business" };
}

export function countBetween(country: Country, first: number, second: number, options: Options) {
  const from = Math.min(first, second);
  const to = Math.max(first, second);
  let weekend = 0;
  const skipped: Skipped[] = [];
  for (let day = from; day <= to; day++) {
    const status = classify(country, day, options);
    if (status.kind === "weekend") weekend += 1;
    else if ("holidays" in status) skipped.push({ day, kind: status.kind, holidays: status.holidays });
  }
  const total = to - from + 1;
  return { from, to, total, weekend, skipped, businessDays: total - weekend - skipped.length };
}

export function addBusinessDays(country: Country, start: number, count: number, direction: Direction, options: Options) {
  const step = direction === "after" ? 1 : -1;
  let day = start;
  let found = 0;
  let weekend = 0;
  const skipped: Skipped[] = [];
  while (found < count) {
    day += step;
    const status = classify(country, day, options);
    if (status.kind === "business") found += 1;
    else if (status.kind === "weekend") weekend += 1;
    else if ("holidays" in status) skipped.push({ day, kind: status.kind, holidays: status.holidays });
  }
  return { day, total: Math.abs(day - start), weekend, skipped: skipped.sort((a, b) => a.day - b.day) };
}

export function readDate(text: string) {
  if (!text) return "empty";
  const day = parseIsoDate(text);
  if (day === null) return "invalid";
  const year = yearOf(day);
  return year >= yearRange.min && year <= yearRange.max ? day : "invalid";
}

export function readCount(text: string, locale: string) {
  if (!text.trim()) return "empty";
  const value = parseNumber(text, locale);
  return value !== null && Number.isInteger(value) && value >= 1 && value <= maxCount ? value : "invalid";
}

export function verifiedYears(country: Country) {
  const [first, last] = calendars[country].verified;
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

export function isVerified(country: Country, from: number, to: number) {
  const [first, last] = calendars[country].verified;
  return yearOf(Math.min(from, to)) >= first && yearOf(Math.max(from, to)) <= last;
}

const regions = new Map<string, Country>([
  ["AR", "ar"],
  ["BR", "br"],
  ["CL", "cl"],
  ["CO", "co"],
  ["EC", "ec"],
  ["MX", "mx"],
  ["PE", "pe"],
  ["UY", "uy"],
]);

const fallbackCountries: Record<Lang, Country> = { es: "pe", pt: "br", en: "pe" };

function regionOf(tag: string) {
  try {
    return new Intl.Locale(tag).region;
  } catch {
    return undefined;
  }
}

export function fallbackCountry(lang: Lang) {
  return fallbackCountries[lang];
}

export function countryFromLanguages(languages: readonly string[], lang: Lang) {
  for (const tag of languages) {
    const country = regions.get(regionOf(tag) ?? "");
    if (country) return country;
  }
  return fallbackCountries[lang];
}
