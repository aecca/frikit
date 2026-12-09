import { cents, ctsDepositBy, familyAllowanceOn, lastDayOfMonth, monthsBetween, nextWorkday, type Regime, regimeShare } from "~/lib/peru-labor";
import { calculateGratification, fullMonths, type Half, semesterOf } from "../gratification-calculator/logic";

export type Deposit = "may" | "november";

export type Period = { deposit: Deposit; year: number; from: string; to: string; payBy: string; gratification: Half; gratificationYear: number };

export function periodOf(deposit: Deposit, year: number): Period {
  return deposit === "may"
    ? { deposit, year, from: `${year - 1}-11-01`, to: `${year}-04-30`, payBy: nextWorkday(`${year}-${ctsDepositBy.mayDepositBy}`), gratification: "december", gratificationYear: year - 1 }
    : { deposit, year, from: `${year}-05-01`, to: `${year}-10-31`, payBy: nextWorkday(`${year}-${ctsDepositBy.novemberDepositBy}`), gratification: "july", gratificationYear: year };
}

export function upcomingPeriod(today: string): Period {
  const year = Number(today.slice(0, 4));
  return [periodOf("may", year), periodOf("november", year)].find((period) => today <= period.payBy) ?? periodOf("may", year + 1);
}

export function previousPeriod(period: Period) {
  return period.deposit === "may" ? periodOf("november", period.year - 1) : periodOf("may", period.year);
}

export function timeWorked(start: string | null, period: Period) {
  if (!start || start <= period.from) return { months: 6, days: 0 };
  if (start > period.to) return { months: 0, days: 0 };
  const [year, month, day] = start.split("-").map(Number);
  if (day === 1) return { months: monthsBetween(start, period.to) + 1, days: 0 };
  return { months: monthsBetween(start, period.to), days: lastDayOfMonth(year, month) - day + 1 };
}

export type CtsInput = {
  period: Period;
  salary: number;
  family: boolean;
  variable: number;
  gratification: number;
  months: number;
  days: number;
  regime: Regime;
};

export function calculateCts(input: CtsInput) {
  const allowance = input.family ? familyAllowanceOn(input.period.to) : 0;
  const sixth = cents(input.gratification / 6);
  const computable = cents(input.salary + allowance + input.variable + sixth);
  const months = Math.min(6, Math.max(0, Math.floor(input.months)));
  const days = months >= 6 ? 0 : Math.min(30, Math.max(0, Math.floor(input.days)));
  const owed = months >= 1 || days >= 30;
  const share = owed ? regimeShare[input.regime] : 0;
  const byMonths = cents((computable / 12) * months * share);
  const byDays = cents((computable / 360) * days * share);
  return { allowance, sixth, computable, months, days, owed, byMonths, byDays, total: cents(byMonths + byDays) };
}

export type CtsPay = { salary: number; family: boolean; variable: number; start: string | null; regime: Regime };

export function periodGratification(period: Period, pay: CtsPay) {
  const semester = semesterOf(period.gratification, period.gratificationYear);
  return calculateGratification({
    semester,
    salary: pay.salary,
    family: pay.family,
    variable: pay.variable,
    months: fullMonths(pay.start, semester),
    regime: pay.regime,
    health: "essalud",
  }).gratification;
}
