import laborJson from "../../data/pe/labor.json";
import { currentValue, fraction, inForce, readData } from "./country-data";

export type Regime = "general" | "small" | "micro";

export type Health = "essalud" | "eps";

export const regimes: readonly Regime[] = ["general", "small", "micro"];

const labor = readData("pe/labor.json", laborJson);

const smallCompany = currentValue(labor.smallCompany);
const microCompany = currentValue(labor.microCompany);
const generalVacationDays = currentValue(labor.vacationDays);
const bonus = currentValue(labor.gratificationBonus);

export const regimeShare: Record<Regime, number> = { general: 1, small: fraction(smallCompany.benefitsShare), micro: fraction(microCompany.benefitsShare) };

export const vacationShare: Record<Regime, number> = {
  general: 1,
  small: smallCompany.vacationDays / generalVacationDays,
  micro: microCompany.vacationDays / generalVacationDays,
};

export const healthBonus: Record<Health, number> = { essalud: fraction(bonus.essalud), eps: fraction(bonus.eps) };

export const probationMonths = currentValue(labor.probationMonths);

export const dismissalPay = currentValue(labor.dismissal);

export const smallBusinessDismissal: Record<Exclude<Regime, "general">, { daysPerYear: number; maxDays: number }> = {
  small: { daysPerYear: smallCompany.dismissalDaysPerYear, maxDays: smallCompany.dismissalMaxDays },
  micro: { daysPerYear: microCompany.dismissalDaysPerYear, maxDays: microCompany.dismissalMaxDays },
};

export const gratificationPayBy = currentValue(labor.gratification);

export const ctsDepositBy = currentValue(labor.cts);

export function familyAllowanceOn(date: string) {
  return (inForce(labor.minimumWage, date).value * currentValue(labor.familyAllowance)) / 100;
}

export function cents(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function monthsBetween(from: string, to: string) {
  const [fromYear, fromMonth] = from.split("-").map(Number);
  const [toYear, toMonth] = to.split("-").map(Number);
  return (toYear - fromYear) * 12 + (toMonth - fromMonth);
}

export function lastDayOfMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function nextWorkday(date: string) {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const shift = weekday === 6 ? 2 : weekday === 0 ? 1 : 0;
  return shift ? new Date(Date.parse(`${date}T00:00:00Z`) + shift * 86_400_000).toISOString().slice(0, 10) : date;
}
