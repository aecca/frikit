import { currentValue, inForce, readData, startOf } from "~/lib/country-data";
import laborJson from "../../../data/mx/labor.json";

export type Exit = "resignation" | "justified" | "unjustified" | "constructive";

export const exits: readonly Exit[] = ["resignation", "justified", "unjustified", "constructive"];

const labor = readData("mx/labor.json", laborJson);

const vacations = currentValue(labor.vacations);

const seniorityPremium = currentValue(labor.seniorityPremium);

const dismissal = currentValue(labor.dismissal);

export const yearEndBonusDays = currentValue(labor.yearEndBonus);

export const vacationBonusPercent = currentValue(labor.vacationBonus);

export const firstDay = startOf(labor.minimumWage[0]);

export function minimumWageOn(date: string, border: boolean) {
  const wage = inForce(labor.minimumWage, date).value;
  return border ? wage.border : wage.general;
}

export type MinimumWage = "general" | "border";

export function minimumWageLevel(dailyWage: number, date: string): MinimumWage | null {
  const entry = inForce(labor.minimumWage, date);
  if (startOf(entry) > date) return null;
  return dailyWage <= entry.value.general ? "general" : dailyWage <= entry.value.border ? "border" : null;
}

export function vacationDays(serviceYear: number) {
  if (serviceYear <= 0) return 0;
  const firstYears = Math.min(serviceYear, vacations.upTo);
  const laterSteps = Math.ceil(Math.max(0, serviceYear - vacations.upTo) / vacations.every);
  return vacations.firstYear + vacations.yearlyIncrease * (firstYears - 1) + vacations.laterIncrease * laterSteps;
}

function round(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function dayNumber(date: string) {
  return Date.parse(`${date}T00:00:00Z`) / 86_400_000;
}

function anniversary(start: string, years: number) {
  const [year, month, day] = start.split("-").map(Number);
  const last = new Date(Date.UTC(year + years, month, 0)).getUTCDate();
  return `${year + years}-${String(month).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

export function serviceOf(start: string, end: string) {
  if (end < start) return { years: 0, days: 0 };
  let years = Number(end.slice(0, 4)) - Number(start.slice(0, 4));
  while (years > 0 && anniversary(start, years) > end) years -= 1;
  return { years, days: dayNumber(end) - dayNumber(anniversary(start, years)) + 1 };
}

export type FiniquitoInput = {
  start: string;
  end: string;
  monthly: number;
  exit: Exit;
  bonusDays: number;
  vacationRate: number;
  pendingDays: number;
  unpaidDays: number;
  border: boolean;
  bonusPaid: boolean;
};

export function settle(input: FiniquitoInput) {
  const daily = round(input.monthly / 30);
  const service = serviceOf(input.start, input.end);
  const share = Math.min(1, service.days / 365);
  const yearsWorked = service.years + share;
  const currentDays = vacationDays(service.years + 1);
  const integrated = round(daily * (1 + input.bonusDays / 365 + (currentDays * input.vacationRate) / 365));

  const yearStart = `${input.end.slice(0, 4)}-01-01`;
  const bonusFrom = input.start > yearStart ? input.start : yearStart;
  const bonusWorked = dayNumber(input.end) - dayNumber(bonusFrom) + 1;
  const decemberBonus = input.end.slice(5, 7) === "12";
  const bonus = decemberBonus && input.bonusPaid ? 0 : round((input.bonusDays * daily * bonusWorked) / 365);

  const proportionalDays = round(currentDays * share);
  const proportional = round(daily * proportionalDays);
  const pendingDays = Math.max(0, Math.floor(input.pendingDays));
  const pending = round(daily * pendingDays);
  const vacationBonus = round((proportional + pending) * input.vacationRate);
  const unpaidDays = Math.max(0, Math.floor(input.unpaidDays));
  const unpaid = round(daily * unpaidDays);

  const minimum = minimumWageOn(input.end, input.border);
  const seniorityCap = seniorityPremium.maxMinimumWages * minimum;
  const seniorityBase = Math.min(Math.max(daily, minimum), seniorityCap);
  const seniorityOwed = input.exit !== "resignation" || service.years >= seniorityPremium.resignationYears;
  const seniority = seniorityOwed ? round(seniorityPremium.daysPerYear * seniorityBase * yearsWorked) : 0;
  const dismissed = input.exit === "unjustified" || input.exit === "constructive";
  const threeMonths = dismissed ? round(dismissal.months * 30 * integrated) : 0;
  const twentyDays = input.exit === "constructive" ? round(dismissal.daysPerYear * integrated * yearsWorked) : 0;

  const total = round(unpaid + bonus + proportional + pending + vacationBonus + seniority + threeMonths + twentyDays);

  return {
    daily,
    integrated,
    service,
    unpaid: { days: unpaidDays, amount: unpaid },
    bonus: { days: bonusWorked, amount: bonus, asked: decemberBonus },
    vacations: { days: proportionalDays, amount: proportional },
    pending: { days: pendingDays, amount: pending },
    vacationBonus,
    seniority: { amount: seniority, base: seniorityBase, capped: daily > seniorityCap },
    threeMonths,
    twentyDays,
    total,
  };
}
