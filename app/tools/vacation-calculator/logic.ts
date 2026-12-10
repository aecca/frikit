import { calculateVacations, type DaysPerWeek } from "~/lib/argentina-labor";
import { currentValue, type Entry, fraction, inForce, readData, startOf } from "~/lib/country-data";
import { leave, type Pay, serviceOf } from "~/lib/uruguay-labor";
import { noDependents } from "~/lib/uruguay-payroll";
import argentinaJson from "../../../data/ar/labor.json";
import mexicoTaxJson from "../../../data/mx/income-tax.json";
import mexicoLaborJson from "../../../data/mx/labor.json";
import uruguayJson from "../../../data/uy/labor.json";
import { minimumWageLevel, vacationBonusPercent, vacationDays } from "../finiquito-calculator/logic";

export { type PayKind, payKinds } from "~/lib/uruguay-labor";

export type Country = "AR" | "MX" | "UY";

export const countries: Country[] = ["AR", "MX", "UY"];

export const weeks: readonly DaysPerWeek[] = [5, 6];

export const weekLength = 7;

export const perWeekOptions = Array.from({ length: weekLength }, (_, index) => index + 1);

const argentina = readData("ar/labor.json", argentinaJson);

const mexicoLabor = readData("mx/labor.json", mexicoLaborJson);

const mexicoTax = readData("mx/income-tax.json", mexicoTaxJson);

const uruguay = readData("uy/labor.json", uruguayJson);

export const argentinaRules = currentValue(argentina.vacations);

export const mexicoRules = currentValue(mexicoLabor.vacations);

export const exemptUmaDays = currentValue(mexicoTax.vacationBonusExemption);

export const uruguayRules = {
  leave: currentValue(uruguay.leave),
  dayWorker: currentValue(uruguay.dayWorker),
  vacationPay: currentValue(uruguay.vacationPay),
};

export const minimumPremium = vacationBonusPercent;

export const maximumPremium = 100;

export const daysPerMonth = currentValue(mexicoLabor.dailyWageDivisor);

function coveredFrom(...lists: readonly (readonly Entry<unknown>[])[]) {
  const years = lists
    .map((list) => startOf(list[0]))
    .filter(Boolean)
    .map((from) => Number(from.slice(0, 4)) + (from.endsWith("-01-01") ? 0 : 1));
  return years.length > 0 ? Math.max(...years) : null;
}

export const firstYears: Record<Country, number | null> = {
  AR: coveredFrom(argentina.vacations),
  MX: coveredFrom(mexicoLabor.uma, mexicoLabor.vacations, mexicoTax.vacationBonusExemption),
  UY: coveredFrom(uruguay.leave, uruguay.dayWorker, uruguay.vacationPay),
};

export function yearsFor(country: Country, thisYear: number) {
  const first = firstYears[country] ?? Number.NEGATIVE_INFINITY;
  return [thisYear - 1, thisYear, thisYear + 1].filter((year) => year >= first);
}

export function defaultYear(country: Country, thisYear: number) {
  const years = yearsFor(country, thisYear);
  return years.includes(thisYear) ? thisYear : (years[0] ?? thisYear);
}

function round(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function yearOf(date: string) {
  return Number(date.slice(0, 4));
}

export function lastDayOf(year: number) {
  return `${year}-12-31`;
}

export function startsDuring(start: string, year: number) {
  return yearOf(start) === year && start > `${year}-01-01`;
}

export type ArgentinaInput = { start: string; year: number; monthlySalary: number; daysPerWeek: DaysPerWeek };

export function argentinaVacations(input: ArgentinaInput) {
  return { ...calculateVacations(input), startsDuring: startsDuring(input.start, input.year) };
}

export type ArgentinaVacations = ReturnType<typeof argentinaVacations>;

export function anniversaryIn(start: string, year: number) {
  const [, month, day] = start.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

export type MexicoInput = { start: string; year: number; monthlySalary: number; premiumRate: number };

export function mexicoVacations(input: MexicoInput) {
  const yearsOfService = Math.max(0, input.year - yearOf(input.start));
  const anniversary = anniversaryIn(input.start, input.year);
  const days = vacationDays(yearsOfService);
  const dayPay = round(input.monthlySalary / daysPerMonth);
  const pay = round(dayPay * days);
  const premium = round(pay * fraction(input.premiumRate));
  const uma = inForce(mexicoLabor.uma, anniversary).value.daily;
  const exemptDays = inForce(mexicoTax.vacationBonusExemption, anniversary).value;
  const exemptLimit = round(uma * exemptDays);
  const capped = Math.min(premium, exemptLimit);
  const minimumWage = minimumWageLevel(dayPay, anniversary);
  const legalPart = input.premiumRate > 0 ? round((premium * Math.min(input.premiumRate, minimumPremium)) / input.premiumRate) : 0;
  const exempt = minimumWage === "general" ? Math.max(capped, legalPart) : capped;
  return {
    year: input.year,
    yearsOfService,
    anniversary,
    firstAnniversary: anniversaryIn(input.start, yearOf(input.start) + 1),
    days,
    dayPay,
    pay,
    premiumRate: input.premiumRate,
    premium,
    uma,
    exemptDays,
    exemptLimit,
    minimumWage,
    exempt,
    taxed: round(premium - exempt),
    total: round(pay + premium),
  };
}

export type MexicoVacations = ReturnType<typeof mexicoVacations>;

export type UruguayInput = { start: string; year: number; pay: Pay; workedDays: number | null; children: number; spouse: boolean; date: string };

export function uruguayVacations(input: UruguayInput) {
  const result = leave({
    pay: input.pay,
    start: input.start,
    year: input.year,
    end: null,
    days: input.workedDays ?? undefined,
    household: { ...noDependents, children: input.children, spouse: input.spouse },
    date: input.date,
  });
  return {
    ...result,
    service: serviceOf(input.start, lastDayOf(input.year)),
    estimated: input.pay.kind === "daily" && input.workedDays === null,
    startsDuring: startsDuring(input.start, input.year),
  };
}

export type UruguayVacations = ReturnType<typeof uruguayVacations>;
