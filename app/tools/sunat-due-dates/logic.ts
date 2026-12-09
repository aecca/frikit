import { inForce, readData, sourcesOf } from "~/lib/country-data";
import schedule from "../../../data/pe/tax-calendar.json";
import { dayOf, weekdayOf, yearOf } from "../business-days/calendar";
import { holidaysOf, verifiedYears } from "../business-days/logic";

export type Taxpayer = { digit: number; good: false } | { good: true };

export type Due = { year: number; month: number; declaration: number; registers: number };

const firstYear = 2026;
const rules = readData("pe/tax-calendar.json", schedule);

function businessDay(year: number, month: number, count: number) {
  const holidays = new Set(holidaysOf("pe", year).map((holiday) => holiday.day));
  let found = 0;
  let day = dayOf(year, month, 1);
  for (;;) {
    const weekday = weekdayOf(day);
    if (weekday !== 0 && weekday !== 6 && !holidays.has(day)) found += 1;
    if (found === count) return day;
    day += 1;
  }
}

export function periodYears() {
  return verifiedYears("pe").filter((year) => year >= firstYear);
}

function publication(year: number) {
  return rules.published.find((entry) => entry.value === year);
}

export function isOfficial(year: number) {
  return publication(year) !== undefined;
}

export function sourceOf(year: number) {
  return sourcesOf(publication(year) ?? inForce(rules.declaration, `${year}-01-01`))[0];
}

function dueDay(days: { lastDigit: number[]; goodTaxpayers: number }, taxpayer: Taxpayer) {
  return taxpayer.good ? days.goodTaxpayers : days.lastDigit[taxpayer.digit];
}

export function dueDates(year: number, taxpayer: Taxpayer): Due[] {
  const periodStart = `${year}-01-01`;
  const declaration = dueDay(inForce(rules.declaration, periodStart).value, taxpayer);
  const registers = dueDay(inForce(rules.registers, periodStart).value, taxpayer);
  return Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    const dueYear = month === 12 ? year + 1 : year;
    const dueMonth = month === 12 ? 1 : month + 1;
    return {
      year,
      month,
      declaration: businessDay(dueYear, dueMonth, declaration),
      registers: businessDay(dueYear, dueMonth, registers),
    };
  });
}

export function nextDue(today: number, taxpayer: Taxpayer) {
  for (const year of periodYears()) {
    const due = dueDates(year, taxpayer).find((item) => item.declaration >= today);
    if (due) return due;
  }
  return null;
}

export function shownYear(picked: number | null, next: Due | null, today: number) {
  const years = periodYears();
  return [picked, next?.year, yearOf(today)].find((option) => option != null && years.includes(option)) ?? years[years.length - 1];
}
