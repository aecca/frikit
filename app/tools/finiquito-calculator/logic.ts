export type Exit = "resignation" | "justified" | "unjustified" | "constructive";

export const exits: readonly Exit[] = ["resignation", "justified", "unjustified", "constructive"];

export const firstDay = "2026-01-01";

const minimumWages: readonly (readonly [string, number, number])[] = [
  ["2026-01-01", 315.04, 440.87],
  ["2027-01-01", 348.12, 462.91],
];

export function minimumWageOn(date: string, border: boolean) {
  const [, general, north] = minimumWages.reduce((found, entry) => (date >= entry[0] ? entry : found), minimumWages[0]);
  return border ? north : general;
}

export function vacationDays(serviceYear: number) {
  if (serviceYear <= 0) return 0;
  if (serviceYear <= 5) return 10 + 2 * serviceYear;
  return 22 + 2 * Math.floor((serviceYear - 6) / 5);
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
  const seniorityBase = Math.min(Math.max(daily, minimum), 2 * minimum);
  const seniorityOwed = input.exit !== "resignation" || service.years >= 15;
  const seniority = seniorityOwed ? round(12 * seniorityBase * yearsWorked) : 0;
  const dismissed = input.exit === "unjustified" || input.exit === "constructive";
  const threeMonths = dismissed ? round(90 * integrated) : 0;
  const twentyDays = input.exit === "constructive" ? round(20 * integrated * yearsWorked) : 0;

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
    seniority: { amount: seniority, base: seniorityBase, capped: daily > 2 * minimum },
    threeMonths,
    twentyDays,
    total,
  };
}
