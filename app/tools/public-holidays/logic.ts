import type { Lang } from "~/lib/paths";
import { isoDate, weekdayOf, yearOf } from "../business-days/calendar";
import { calendars, type Country, holidaysOf, optionalDaysOf, verifiedYears } from "../business-days/logic";

export { countries, type Country } from "../business-days/logic";

export type Kind = "holiday" | "optional";

export type Entry = { day: number; date: string; names: string[]; kind: Kind; movedFrom?: number; rest: number };

function isWeekend(day: number) {
  const weekday = weekdayOf(day);
  return weekday === 0 || weekday === 6;
}

function daysOff(country: Country, year: number, kinds: readonly Kind[]) {
  const off = new Set<number>();
  for (const near of [year - 1, year, year + 1]) {
    for (const holiday of holidaysOf(country, near)) off.add(holiday.day);
    if (kinds.includes("optional")) for (const day of optionalDaysOf(country, near)) off.add(day.day);
  }
  return off;
}

function restAround(day: number, off: Set<number>) {
  const resting = (candidate: number) => off.has(candidate) || isWeekend(candidate);
  let first = day;
  let last = day;
  while (resting(first - 1)) first -= 1;
  while (resting(last + 1)) last += 1;
  return last - first + 1;
}

export function yearEntries(country: Country, year: number, lang: Lang): Entry[] {
  const holidays = daysOff(country, year, ["holiday"]);
  const withOptional = daysOff(country, year, ["holiday", "optional"]);
  const entries = new Map<string, Entry>();
  const add = (kind: Kind, list: ReturnType<typeof holidaysOf>) => {
    for (const holiday of list) {
      const key = `${kind}:${holiday.day}`;
      const entry = entries.get(key);
      const name = holiday.name[lang];
      if (entry) {
        if (!entry.names.includes(name)) entry.names.push(name);
        continue;
      }
      entries.set(key, {
        day: holiday.day,
        date: isoDate(holiday.day),
        names: [name],
        kind,
        ...(holiday.movedFrom === undefined ? {} : { movedFrom: holiday.movedFrom }),
        rest: restAround(holiday.day, kind === "holiday" ? holidays : withOptional),
      });
    }
  };
  add("holiday", holidaysOf(country, year));
  add("optional", optionalDaysOf(country, year));
  return [...entries.values()].sort((a, b) => a.day - b.day || (a.kind === b.kind ? 0 : a.kind === "holiday" ? -1 : 1));
}

export function nextHoliday(country: Country, today: number, lang: Lang) {
  for (const year of [yearOf(today), yearOf(today) + 1]) {
    const next = yearEntries(country, year, lang).find((entry) => entry.kind === "holiday" && entry.day >= today);
    if (next) return next;
  }
  return null;
}

export function yearsOf(country: Country) {
  return verifiedYears(country);
}

export function sourceOf(country: Country) {
  return calendars[country].source;
}

function escapeText(text: string) {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

const encoder = new TextEncoder();

function fold(line: string) {
  const parts: string[] = [];
  let current = "";
  for (const char of line) {
    if (encoder.encode(current + char).length > (parts.length === 0 ? 75 : 74)) {
      parts.push(current);
      current = "";
    }
    current += char;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

function compact(day: number) {
  return isoDate(day).replaceAll("-", "");
}

export function toIcs(entries: readonly Entry[], calendarName: string, country: Country, now: Date, label: (entry: Entry) => string) {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//frikit//public-holidays//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(calendarName)}`,
    ...entries.flatMap((entry) => [
      "BEGIN:VEVENT",
      `UID:${entry.date}-${entry.kind}-${country}@frikit.app`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(entry.day)}`,
      `DTEND;VALUE=DATE:${compact(entry.day + 1)}`,
      `SUMMARY:${escapeText(label(entry))}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
