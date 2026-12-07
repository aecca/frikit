export type Regime = "general" | "small" | "micro";

export type Health = "essalud" | "eps";

export const regimes: readonly Regime[] = ["general", "small", "micro"];

export const regimeShare: Record<Regime, number> = { general: 1, small: 0.5, micro: 0 };

export const healthBonus: Record<Health, number> = { essalud: 0.09, eps: 0.0675 };

const minimumWages: readonly (readonly [string, number])[] = [
  ["2022-05-01", 1025],
  ["2025-01-01", 1130],
  ["2026-10-01", 1230],
];

function minimumWageOn(date: string) {
  return minimumWages.reduce((amount, [from, value]) => (date >= from ? value : amount), minimumWages[0][1]);
}

export function familyAllowanceOn(date: string) {
  return minimumWageOn(date) / 10;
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
