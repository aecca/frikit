import { calculateSac, semesterOf } from "~/lib/argentina-labor";
import { currentValue, inForce, readData, startOf } from "~/lib/country-data";
import { aguinaldo, type Pay, periodOf as uruguayPeriod } from "~/lib/uruguay-labor";
import argentinaLaborJson from "../../../data/ar/labor.json";
import mexicoTaxJson from "../../../data/mx/income-tax.json";
import mexicoLaborJson from "../../../data/mx/labor.json";
import uruguayLaborJson from "../../../data/uy/labor.json";
import { minimumWageLevel } from "../finiquito-calculator/logic";

export { type Pay, type PayKind, payKinds } from "~/lib/uruguay-labor";

export type Country = "AR" | "MX" | "UY";

export const countries: readonly Country[] = ["AR", "MX", "UY"];

export type Half = "june" | "december";

export const halves: readonly Half[] = ["june", "december"];

export type Period = { half: Half; year: number; from: string; to: string; payBy: string };

const argentinaSac = currentValue(readData("ar/labor.json", argentinaLaborJson).sac);

const mexicoLabor = readData("mx/labor.json", mexicoLaborJson);

const mexicoTax = readData("mx/income-tax.json", mexicoTaxJson);

const uruguayLabor = readData("uy/labor.json", uruguayLaborJson);

export const argentinaShare = argentinaSac.share;

export const legalDays = currentValue(mexicoLabor.yearEndBonus);

export const dailyDivisor = currentValue(mexicoLabor.dailyWageDivisor);

export const exemptDays = currentValue(mexicoTax.yearEndBonusExemption);

export const uruguayDivisor = currentValue(uruguayLabor.aguinaldo).divisor;

export const weeksPerMonth = currentValue(uruguayLabor.dayWorker).weeksPerMonth;

export const uruguayFirstYear = yearOf(startOf(uruguayLabor.aguinaldoPayBy[0]));

export const weekLength = 7;

export const perWeekOptions = Array.from({ length: weekLength }, (_, index) => index + 1);

export const defaultPerWeek = 5;

const dayMs = 86_400_000;

function yearOf(date: string) {
  return Number(date.slice(0, 4));
}

function round(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function dayNumber(date: string) {
  return Math.round(Date.parse(`${date}T00:00:00Z`) / dayMs);
}

function shiftDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * dayMs).toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string) {
  return to < from ? 0 : dayNumber(to) - dayNumber(from) + 1;
}

export function periodOf(country: Country, half: Half, year: number): Period {
  if (country === "MX") {
    const payBefore = inForce(mexicoLabor.yearEndBonusPayBefore, `${year}-01-01`).value;
    return { half: "december", year, from: `${year}-01-01`, to: `${year}-12-31`, payBy: shiftDays(`${year}-${payBefore}`, -1) };
  }
  if (country === "UY") return uruguayPeriod(half, year);
  const semester = semesterOf(year, half === "june" ? 1 : 2);
  return { half, year, from: semester.from, to: semester.to, payBy: semester.due };
}

function paymentsOf(country: Country, year: number) {
  const paid: readonly Half[] = country === "MX" ? ["december"] : halves;
  return paid.map((half) => periodOf(country, half, year));
}

export function upcomingPeriod(country: Country, today: string): Period {
  const year = yearOf(today);
  return paymentsOf(country, year).find((period) => today <= period.payBy) ?? paymentsOf(country, year + 1)[0];
}

export function previousPeriod(country: Country, period: Period): Period {
  const earlier = [...paymentsOf(country, period.year - 1), ...paymentsOf(country, period.year)].filter((item) => item.payBy < period.payBy);
  return earlier[earlier.length - 1];
}

export function paymentOptions(country: Country, today: string) {
  const upcoming = upcomingPeriod(country, today);
  return [previousPeriod(country, upcoming), upcoming];
}

export type ArgentinaInput = { period: Period; bestSalary: number; start: string | null; end: string | null };

export function argentinaAguinaldo(input: ArgentinaInput) {
  const { period } = input;
  const sac = calculateSac({ year: period.year, half: period.half === "june" ? 1 : 2, bestSalary: input.bestSalary, start: input.start, end: input.end });
  return { bestSalary: sac.base, share: sac.rate, days: sac.days, periodDays: sac.periodDays, amount: sac.total };
}

export type MexicoInput = { period: Period; monthly: number; days: number; start: string | null };

export function mexicoAguinaldo(input: MexicoInput) {
  const { period } = input;
  const daily = round(input.monthly / dailyDivisor);
  const first = input.start !== null && input.start > period.from ? input.start : period.from;
  const worked = daysBetween(first, period.to);
  const yearDays = daysBetween(period.from, period.to);
  const amount = round((daily * input.days * worked) / yearDays);
  const uma = inForce(mexicoLabor.uma, period.payBy);
  const umaDays = inForce(mexicoTax.yearEndBonusExemption, period.payBy).value;
  const exemptLimit = round(umaDays * uma.value.daily);
  const capped = Math.min(amount, exemptLimit);
  const minimumWage = minimumWageLevel(daily, period.payBy);
  const legalPart = input.days > 0 ? round((amount * Math.min(input.days, legalDays)) / input.days) : 0;
  const exempt = minimumWage === "general" ? Math.max(capped, legalPart) : capped;
  return {
    daily,
    days: input.days,
    worked,
    yearDays,
    amount,
    uma: uma.value.daily,
    umaFrom: startOf(uma),
    umaDays,
    exemptLimit,
    minimumWage,
    exempt,
    taxable: round(amount - exempt),
  };
}

export type UruguayInput = { period: Period; pay: Pay; start: string | null; end: string | null; days: number | null };

export function uruguayAguinaldo(input: UruguayInput) {
  const { period, pay } = input;
  const result = aguinaldo({ period, pay, start: input.start ?? period.from, end: input.end, days: input.days ?? undefined });
  return {
    payKind: pay.kind,
    from: result.from,
    to: result.to,
    worked: result.worked,
    jornales: result.jornales,
    estimated: pay.kind === "daily" && input.days === null,
    earned: result.earned,
    divisor: result.divisor,
    amount: result.amount,
    payByYear: yearOf(startOf(inForce(uruguayLabor.aguinaldoPayBy, `${period.year}-01-01`))),
  };
}
