import { dayOf, weekdayOf } from "../business-days/calendar";
import { holidaysOf, verifiedYears } from "../business-days/logic";

export type Taxpayer = { digit: number; good: false } | { good: true };

export type Due = { year: number; month: number; declaration: number; registers: number };

const firstYear = 2026;
const officialYears = [2026];
const declarationDays = [11, 12, 13, 13, 14, 14, 15, 15, 16, 16];
const goodDeclarationDay = 17;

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

export function isOfficial(year: number) {
  return officialYears.includes(year);
}

export function sourceOf(year: number) {
  return isOfficial(year)
    ? `https://www.sunat.gob.pe/orientacion/cronogramas/${year}/cObligacionMensual${year}.html`
    : "https://www.sunat.gob.pe/legislacion/superin/2022/281-2022.pdf";
}

export function dueDates(year: number, taxpayer: Taxpayer): Due[] {
  const declaration = taxpayer.good ? goodDeclarationDay : declarationDays[taxpayer.digit];
  return Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    const dueYear = month === 12 ? year + 1 : year;
    const dueMonth = month === 12 ? 1 : month + 1;
    return {
      year,
      month,
      declaration: businessDay(dueYear, dueMonth, declaration),
      registers: businessDay(dueYear, dueMonth, declaration - 1),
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
