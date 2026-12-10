import { currentValue, fraction, inForce, readData, sourcesOf } from "~/lib/country-data";
import laborJson from "../../../data/cl/labor.json";
import { parseIsoDate, weekdayOf, weekdays, yearOf } from "../business-days/calendar";
import { holidaysOf } from "../business-days/logic";

export type Cause = "needs" | "term" | "misconduct" | "resignation";

export const causes: readonly Cause[] = ["needs", "term", "misconduct", "resignation"];

const labor = readData("cl/labor.json", laborJson);

export const severance = currentValue(labor.severancePay);

const notice = currentValue(labor.notice);

export const surcharges = currentValue(labor.dismissalSurcharge);

export const vacation = currentValue(labor.vacation);

export const capUf = severance.capUf;

export const noticeDays = notice.days;

export const minYears = severance.minYears;

export const ufSource = sourcesOf(labor.previousMonthUf[labor.previousMonthUf.length - 1])[0];

export function ufOn(date: string) {
  return inForce(labor.previousMonthUf, date).value;
}

function parts(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

function addMonths(date: string, count: number) {
  const { year, month, day } = parts(date);
  const index = year * 12 + month - 1 + count;
  const last = new Date(Date.UTC(Math.floor(index / 12), (index % 12) + 1, 0)).getUTCDate();
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

function dayNumber(date: string) {
  return Date.parse(`${date}T00:00:00Z`) / 86_400_000;
}

export function elapsed(from: string, to: string) {
  if (to <= from) return { years: 0, months: 0, days: 0 };
  const a = parts(from);
  const b = parts(to);
  let months = (b.year - a.year) * 12 + b.month - a.month;
  while (months > 0 && addMonths(from, months) > to) months -= 1;
  return { years: Math.floor(months / 12), months: months % 12, days: dayNumber(to) - dayNumber(addMonths(from, months)) };
}

const holidayDays = new Map<number, Set<number>>();

function isHoliday(day: number) {
  const year = yearOf(day);
  let found = holidayDays.get(year);
  if (!found) {
    found = new Set(holidaysOf("cl", year).map((holiday) => holiday.day));
    holidayDays.set(year, found);
  }
  return found.has(day);
}

function isWorkingDay(day: number) {
  const weekday = weekdayOf(day);
  return weekday !== weekdays.saturday && weekday !== weekdays.sunday && !isHoliday(day);
}

export function calendarDays(end: string, workingDays: number) {
  let left = workingDays;
  let added = 0;
  let day = parseIsoDate(end) ?? 0;
  while (left > 1e-9) {
    day += 1;
    if (isWorkingDay(day)) left -= Math.min(1, left);
    else added += 1;
  }
  return workingDays + added;
}

export function yearlyVacation(years: number, southern: boolean) {
  const progressive = years > vacation.progressiveAfterYears ? Math.floor((years - vacation.progressiveAfterYears) / vacation.progressiveEveryYears) : 0;
  return (southern ? vacation.southernDays : vacation.days) + progressive;
}

export function surchargeRate(cause: Cause, implausible: boolean) {
  if (cause === "needs") return surcharges.companyNeeds;
  if (cause === "term") return surcharges.contractEnd;
  if (cause === "misconduct") return implausible ? surcharges.implausible : surcharges.misconduct;
  return 0;
}

function pesos(value: number) {
  return Math.round(value + Number.EPSILON);
}

function hundredths(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export type FiniquitoInput = {
  start: string;
  end: string;
  salary: number;
  extras: number;
  cause: Cause;
  unjustified: boolean;
  implausible: boolean;
  noticeGiven: boolean;
  unpaidDays: number;
  vacationDays: number;
  southern: boolean;
  uf: number;
};

export function settle(input: FiniquitoInput) {
  const service = elapsed(input.start, input.end);
  const monthly = input.salary + input.extras;
  const cap = pesos(severance.capUf * input.uf);
  const base = Math.min(monthly, cap);
  const judged = input.cause !== "resignation" && input.unjustified;
  const owed = input.cause === "needs" || judged;

  const fractionCounts = service.months > severance.fractionMonths || (service.months === severance.fractionMonths && service.days > 0);
  const years = owed && service.years >= severance.minYears ? service.years + (fractionCounts ? 1 : 0) : 0;
  const maxDays = input.start < severance.noMaxHiredBefore ? Number.POSITIVE_INFINITY : severance.maxDays;
  const severanceDays = Math.min(years * severance.daysPerYear, maxDays);
  const severancePay = pesos((base / 30) * severanceDays);
  const rate = judged ? surchargeRate(input.cause, input.implausible) : 0;
  const surcharge = pesos(severancePay * fraction(rate));
  const noticePay = owed && !(input.cause === "needs" && input.noticeGiven) ? pesos(base * notice.months) : 0;

  const yearly = yearlyVacation(service.years, input.southern);
  const proportional = (yearly / 12) * service.months + (yearly / 360) * service.days;
  const pendingVacation = Math.max(0, input.vacationDays);
  const vacationCalendar = calendarDays(input.end, proportional + pendingVacation);
  const vacationPay = pesos((input.salary / 30) * vacationCalendar);

  const unpaidDays = Math.max(0, Math.floor(input.unpaidDays));
  const unpaid = pesos((monthly / 30) * unpaidDays);

  return {
    service,
    base,
    cap,
    capped: owed && monthly > cap,
    severance: { years: severanceDays / severance.daysPerYear, amount: severancePay, short: owed && service.years < severance.minYears },
    surcharge: { rate, amount: surcharge },
    notice: noticePay,
    vacation: {
      yearly,
      proportional: hundredths(proportional),
      pending: pendingVacation,
      calendar: hundredths(vacationCalendar),
      amount: vacationPay,
    },
    unpaid: { days: unpaidDays, amount: unpaid },
    total: unpaid + vacationPay + noticePay + severancePay + surcharge,
  };
}
