import { type Entry, type HolidayFile, type HolidayRule, sourcesOf } from "~/lib/country-data";
import type { Localized } from "~/lib/paths";
import { dayOf, easterSunday, isoDate, juneSolstice, localDay, nthWeekday, parseIsoDate, weekdayOf, weekdays } from "./calendar";

export type Name = Localized<string>;

export type Holiday = { day: number; name: Name; movedFrom?: number };

export type CountryCalendar = {
  holidays: (year: number) => Holiday[];
  optional?: (year: number) => Holiday[];
  verified: readonly [number, number];
  source: string;
};

const weekdayNames = Object.keys(weekdays) as (keyof typeof weekdays)[];

function originalDay(rule: HolidayRule, year: number) {
  if (rule.date !== undefined) {
    if (rule.date.length === 5) return dayOf(year, Number(rule.date.slice(0, 2)), Number(rule.date.slice(3)));
    return rule.date.startsWith(`${year}-`) ? parseIsoDate(rule.date) : null;
  }
  if (rule.easter !== undefined) return easterSunday(year) + rule.easter;
  if (rule.nthWeekday) return nthWeekday(year, rule.nthWeekday.month, weekdays[rule.nthWeekday.weekday], rule.nthWeekday.nth);
  if (rule.juneSolstice) return localDay(juneSolstice(year), rule.juneSolstice.utcOffset);
  return null;
}

function applies(entry: Entry<HolidayRule>, day: number, year: number) {
  const date = isoDate(day);
  if (entry.year !== undefined && entry.year !== year) return false;
  if (entry.from !== undefined && date < entry.from) return false;
  if (entry.until !== undefined && date > entry.until) return false;
  if (entry.value.every !== undefined && (year - Number(entry.from?.slice(0, 4))) % entry.value.every !== 0) return false;
  return entry.value.onlyOn === undefined || entry.value.onlyOn.includes(weekdayNames[weekdayOf(day)]);
}

function shifted(rule: HolidayRule, day: number, taken: Set<number>) {
  if (!rule.move) return day;
  const target = day + (rule.move[weekdayNames[weekdayOf(day)]] ?? 0);
  return rule.keepIfTaken && taken.has(target) ? day : target;
}

function holidaysIn(rules: readonly Entry<HolidayRule>[], year: number, moves: ReadonlyMap<string, string>) {
  const holidays: Holiday[] = [];
  const taken = new Set<number>();
  for (const entry of rules) {
    const original = originalDay(entry.value, year);
    if (original === null || !applies(entry, original, year)) continue;
    const decreed = moves.get(isoDate(original));
    const day = decreed === undefined ? shifted(entry.value, original, taken) : (parseIsoDate(decreed) ?? original);
    holidays.push(day === original ? { day, name: entry.value.name } : { day, name: entry.value.name, movedFrom: original });
    taken.add(day);
  }
  return holidays;
}

export function calendarOf(file: HolidayFile): CountryCalendar {
  const [calendar] = file.calendar;
  const moves = new Map((file.moved ?? []).map((move) => [move.value.date, move.value.to]));
  const optional = file.optional;
  return {
    holidays: (year) => holidaysIn(file.holidays, year, moves),
    ...(optional ? { optional: (year: number) => holidaysIn(optional, year, moves) } : {}),
    verified: [calendar.value.firstYear, calendar.value.lastYear],
    source: sourcesOf(calendar)[0],
  };
}
