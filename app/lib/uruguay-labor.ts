import laborJson from "../../data/uy/labor.json";
import { currentValue, fraction, inForce, readData, today } from "./country-data";
import { amount, cents, type Household, payroll } from "./uruguay-payroll";

export type Pay = { kind: "monthly"; salary: number; variable: number } | { kind: "daily"; wage: number; variable: number; daysPerWeek: number };

export type PayKind = Pay["kind"];

export const payKinds: readonly PayKind[] = ["monthly", "daily"];

export type Half = "june" | "december";

export const halves: readonly Half[] = ["june", "december"];

export type AguinaldoPeriod = { half: Half; year: number; from: string; to: string; payBy: string };

export type Span = { years: number; months: number; days: number };

export type Worked = { months: number; days: number };

export type Incidences = "none" | "aguinaldoAndLeave" | "all";

export const incidenceOptions: readonly Incidences[] = ["none", "aguinaldoAndLeave", "all"];

export type Special = "none" | "illness" | "accident" | "pregnancy" | "harassment";

export const specials: readonly Special[] = ["none", "illness", "accident", "pregnancy", "harassment"];

export type Reason = "resignation" | "dismissal" | "misconduct";

export const reasons: readonly Reason[] = ["resignation", "dismissal", "misconduct"];

const labor = readData("uy/labor.json", laborJson);

const aguinaldoRule = currentValue(labor.aguinaldo);

const leaveRule = currentValue(labor.leave);

const dayWorker = currentValue(labor.dayWorker);

const vacationPercent = currentValue(labor.vacationPay);

const dismissalRule = currentValue(labor.dismissal);

const dayDismissal = currentValue(labor.dayWorkerDismissal);

const domesticDays = currentValue(labor.domesticDismissal);

const specialRules: Record<Exclude<Special, "none">, { times: number; months: number }> = {
  illness: { times: currentValue(labor.illnessDismissal), months: 0 },
  accident: { times: currentValue(labor.accidentDismissal), months: 0 },
  pregnancy: { times: 1, months: currentValue(labor.pregnancyDismissal) },
  harassment: { times: 1, months: currentValue(labor.harassmentDismissal) },
};

export const rules = {
  aguinaldoDivisor: aguinaldoRule.divisor,
  leaveDays: leaveRule.days,
  leaveExtraFromYears: leaveRule.extraFromYears,
  leaveExtraEveryYears: leaveRule.extraEveryYears,
  vacationPayPercent: vacationPercent,
  dismissalMaxMonths: dismissalRule.maxMonths,
  dismissalAverageMonths: dismissalRule.averageMonths,
  dayWorkerFullYearDays: dayDismissal.fullYearDays,
  dayWorkerMinDays: dayDismissal.minDays,
  dayWorkerMaxDays: dismissalRule.maxMonths * dayDismissal.monthDays,
  domesticMinDays: domesticDays,
  specials: specialRules,
};

function parts(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

function dateOf(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function lastDay(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function dayNumber(date: string) {
  return Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
}

function shiftDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function addMonths(date: string, count: number) {
  const { year, month, day } = parts(date);
  const index = year * 12 + month - 1 + count;
  const nextYear = Math.floor(index / 12);
  const nextMonth = (index % 12) + 1;
  return dateOf(nextYear, nextMonth, Math.min(day, lastDay(nextYear, nextMonth)));
}

function later(a: string, b: string) {
  return a > b ? a : b;
}

function earlier(a: string, b: string) {
  return a < b ? a : b;
}

export function serviceOf(start: string, end: string): Span {
  if (end < start) return { years: 0, months: 0, days: 0 };
  const after = shiftDays(end, 1);
  const a = parts(start);
  const b = parts(after);
  let months = (b.year - a.year) * 12 + b.month - a.month;
  while (months > 0 && addMonths(start, months) > after) months -= 1;
  return { years: Math.floor(months / 12), months: months % 12, days: dayNumber(after) - dayNumber(addMonths(start, months)) };
}

export function calendarSpan(from: string, to: string): Worked {
  if (to < from) return { months: 0, days: 0 };
  const a = parts(from);
  const b = parts(to);
  const opens = a.day === 1;
  const closes = b.day === lastDay(b.year, b.month);
  const span = (b.year - a.year) * 12 + b.month - a.month;
  const whole = span === 0 ? (opens && closes ? 1 : 0) : span - 1 + (opens ? 1 : 0) + (closes ? 1 : 0);
  const loose = span === 0 ? (opens && closes ? 0 : b.day - a.day + 1) : (opens ? 0 : lastDay(a.year, a.month) - a.day + 1) + (closes ? 0 : b.day);
  return { months: whole + Math.floor(loose / leaveRule.monthDays), days: loose % leaveRule.monthDays };
}

function monthsOf(worked: Worked) {
  return worked.months + worked.days / leaveRule.monthDays;
}

function weekDays(pay: Pay) {
  return pay.kind === "daily" ? Math.min(7, amount(pay.daysPerWeek)) : 0;
}

export function estimateDays(pay: Pay, months: number) {
  return cents(weekDays(pay) * dayWorker.weeksPerMonth * months);
}

function dayRate(pay: Pay) {
  return pay.kind === "monthly" ? (amount(pay.salary) + amount(pay.variable)) / leaveRule.monthDays : amount(pay.wage) + amount(pay.variable);
}

export function monthlyPay(pay: Pay) {
  return pay.kind === "monthly"
    ? cents(amount(pay.salary) + amount(pay.variable))
    : cents((amount(pay.wage) + amount(pay.variable)) * weekDays(pay) * dayWorker.weeksPerMonth);
}

function discountOf(pay: Pay, household: Household, date: string) {
  const gross = monthlyPay(pay);
  const month = payroll({ ...household, gross, date });
  const share = gross > 0 ? month.net / gross : 1;
  return { rate: cents((1 - share) * 100), payroll: month, share };
}

function leavePayOf(days: number, rate: number, share: number) {
  const leavePay = cents(days * rate);
  const vacationPay = cents(days * rate * share * fraction(vacationPercent));
  return { leavePay, vacationPay, total: cents(leavePay + vacationPay) };
}

export function periodOf(half: Half, year: number): AguinaldoPeriod {
  const payBy = inForce(labor.aguinaldoPayBy, `${year}-01-01`).value;
  return half === "june"
    ? { half, year, from: `${year - 1}-${aguinaldoRule.juneFrom}`, to: shiftDays(`${year}-${aguinaldoRule.decemberFrom}`, -1), payBy: `${year}-${payBy.june}` }
    : { half, year, from: `${year}-${aguinaldoRule.decemberFrom}`, to: shiftDays(`${year}-${aguinaldoRule.juneFrom}`, -1), payBy: `${year}-${payBy.december}` };
}

export function periodAt(date: string) {
  const { year } = parts(date);
  const december = periodOf("december", year);
  if (date < december.from) return periodOf("june", year);
  return date > december.to ? periodOf("june", year + 1) : december;
}

export function previousPeriod(period: AguinaldoPeriod) {
  return period.half === "june" ? periodOf("december", period.year - 1) : periodOf("june", period.year);
}

export function upcomingPeriod(date: string) {
  const { year } = parts(date);
  return [periodOf("june", year), periodOf("december", year)].find((period) => date <= period.payBy) ?? periodOf("june", year + 1);
}

export type AguinaldoInput = { period: AguinaldoPeriod; pay: Pay; start: string; end: string | null; days?: number };

export function aguinaldo(input: AguinaldoInput) {
  const { period, pay } = input;
  const from = later(input.start, period.from);
  const to = input.end ? earlier(input.end, period.to) : period.to;
  const worked = calendarSpan(from, to);
  const jornales = pay.kind === "daily" ? (to < from ? 0 : cents(amount(input.days ?? estimateDays(pay, monthsOf(worked))))) : null;
  const earned = to < from ? 0 : jornales === null ? cents(monthlyPay(pay) * monthsOf(worked)) : cents(dayRate(pay) * jornales);
  return { period, from, to, worked, jornales, earned, divisor: aguinaldoRule.divisor, amount: cents(earned / aguinaldoRule.divisor) };
}

export type Aguinaldo = ReturnType<typeof aguinaldo>;

export function leaveDaysFor(years: number) {
  const extra = years >= leaveRule.extraFromYears ? Math.floor(years / leaveRule.extraEveryYears) : 0;
  return { base: leaveRule.days, extra, total: leaveRule.days + extra };
}

export type LeaveInput = { pay: Pay; start: string; year: number; end: string | null; days?: number; household: Household; date?: string };

export function leave(input: LeaveInput) {
  const { pay } = input;
  const yearEnd = `${input.year}-12-31`;
  const from = later(input.start, `${input.year}-01-01`);
  const to = input.end ? earlier(input.end, yearEnd) : yearEnd;
  const worked = calendarSpan(from, to);
  const seniority = serviceOf(input.start, to).years;
  const entitlement = leaveDaysFor(seniority);
  const jornales = pay.kind === "daily" ? (to < from ? 0 : cents(amount(input.days ?? estimateDays(pay, monthsOf(worked))))) : null;
  const generated = jornales === null ? (entitlement.total * monthsOf(worked)) / 12 : (jornales * entitlement.total) / dayWorker.leaveYearDays;
  const exact = to < from ? 0 : Math.min(entitlement.total, generated);
  const rate = dayRate(pay);
  const discount = discountOf(pay, input.household, input.date ?? today());
  const paid = leavePayOf(exact, rate, discount.share);
  return {
    from,
    to,
    worked,
    jornales,
    seniority,
    entitlement,
    days: cents(exact),
    dayPay: cents(rate),
    leavePay: paid.leavePay,
    discount: { rate: discount.rate, payroll: discount.payroll },
    netDayPay: cents(rate * discount.share),
    vacationPercent,
    vacationPay: paid.vacationPay,
    total: paid.total,
  };
}

export type Leave = ReturnType<typeof leave>;

export type DismissalYear = { from: string; to: string; full: boolean };

export function dismissalYears(start: string, end: string): DismissalYear[] {
  const years: DismissalYear[] = [];
  for (let back = 0; end >= start; back += 1) {
    const to = addMonths(end, -12 * back);
    if (to < start) break;
    const opening = shiftDays(addMonths(end, -12 * (back + 1)), 1);
    years.push({ from: later(opening, start), to, full: opening >= start });
  }
  return years;
}

export type DismissalInput = {
  pay: Pay;
  start: string;
  end: string;
  domestic: boolean;
  incidences: Incidences;
  special: Special;
  yearDays?: readonly number[];
  household: Household;
  date?: string;
};

function dismissalBase(input: DismissalInput, leaveDays: number) {
  const { pay, incidences } = input;
  const base = pay.kind === "monthly" ? monthlyPay(pay) : cents(dayRate(pay));
  const withIncidences = incidences !== "none";
  const aguinaldoPart = withIncidences ? cents(base / aguinaldoRule.divisor) : 0;
  const leavePart = withIncidences
    ? cents(pay.kind === "monthly" ? (base / leaveRule.monthDays) * (leaveDays / 12) : (base * leaveDays) / dayWorker.leaveYearDays)
    : 0;
  const vacationPart = incidences === "all" ? cents(leavePart * discountOf(pay, input.household, input.date ?? today()).share * fraction(vacationPercent)) : 0;
  return { pay: base, aguinaldo: aguinaldoPart, leave: leavePart, vacationPay: vacationPart, total: cents(base + aguinaldoPart + leavePart + vacationPart) };
}

export function dismissal(input: DismissalInput) {
  const { pay, start, end } = input;
  const service = serviceOf(start, end);
  const base = dismissalBase(input, leaveDaysFor(service.years).total);
  const calendarDays = end < start ? 0 : dayNumber(end) - dayNumber(start) + 1;
  const years =
    pay.kind === "daily"
      ? dismissalYears(start, end).map((year, index) => {
          const jornales = cents(amount(input.yearDays?.[index] ?? estimateDays(pay, year.full ? 12 : monthsOf(calendarSpan(year.from, year.to)))));
          const paid = year.full && jornales >= dayDismissal.fullYearDays ? dayDismissal.monthDays : cents((jornales * dayDismissal.partialDays) / dayDismissal.partialPer);
          return { ...year, jornales, pay: paid };
        })
      : [];
  const qualified = pay.kind === "monthly" ? calendarDays > 0 : years.some((year) => year.jornales > dayDismissal.minDays);
  const entitled = input.domestic ? calendarDays >= domesticDays : qualified;
  const begun = service.months > 0 || service.days > 0;
  const months = pay.kind === "monthly" && entitled ? Math.min(dismissalRule.maxMonths, (service.years + (begun ? 1 : 0)) * dismissalRule.monthsPerYear) : 0;
  const maxDays = dismissalRule.maxMonths * dayDismissal.monthDays;
  const days = pay.kind === "daily" && entitled ? cents(Math.min(maxDays, years.reduce((sum, year) => sum + year.pay, 0))) : 0;
  const common = cents(pay.kind === "monthly" ? months * base.total : days * base.total);
  const monthBase = pay.kind === "monthly" ? base.total : cents(base.total * dayDismissal.monthDays);
  const rule = input.special === "none" ? { times: 1, months: 0 } : specialRules[input.special];
  const special = { kind: input.special, times: rule.times, months: rule.months, amount: cents(common * (rule.times - 1) + monthBase * rule.months) };
  return {
    service,
    calendarDays,
    base,
    entitled,
    months,
    years,
    days,
    maxDays,
    common,
    special,
    total: cents(common + special.amount),
  };
}

export type Dismissal = ReturnType<typeof dismissal>;

export type SettlementInput = {
  pay: Pay;
  start: string;
  end: string;
  reason: Reason;
  domestic: boolean;
  special: Special;
  incidences: Incidences;
  pendingLeaveDays: number;
  aguinaldoPaid: boolean;
  monthDays?: number;
  halfDays?: number;
  civilYearDays?: number;
  yearDays?: readonly number[];
  household: Household;
};

export function settle(input: SettlementInput) {
  const { pay, start, end, household } = input;
  const service = serviceOf(start, end);
  const monthFrom = later(`${end.slice(0, 7)}-01`, start);
  const monthWorked = calendarSpan(monthFrom, end);
  const monthJornales = pay.kind === "daily" ? cents(amount(input.monthDays ?? estimateDays(pay, monthsOf(monthWorked)))) : null;
  const monthAmount = cents(pay.kind === "monthly" ? amount(pay.salary) * monthsOf(monthWorked) : amount(pay.wage) * (monthJornales ?? 0));

  const currentLeave = leave({ pay, start, year: parts(end).year, end, days: input.civilYearDays, household, date: end });
  const pendingDays = cents(amount(input.pendingLeaveDays));
  const pendingLeave = { days: pendingDays, ...leavePayOf(pendingDays, dayRate(pay), discountOf(pay, household, end).share) };

  const misconduct = input.reason === "misconduct";
  const period = periodAt(end);
  const current = aguinaldo({ period, pay, start, end, days: input.halfDays });
  const previous = previousPeriod(period);
  const pending = end <= previous.payBy && start <= previous.to ? previous : null;
  const owedBefore = pending && !input.aguinaldoPaid ? aguinaldo({ period: pending, pay, start, end: null }) : null;
  const aguinaldoAmount = cents((misconduct ? 0 : current.amount) + (owedBefore?.amount ?? 0));

  const dismissed =
    input.reason === "dismissal"
      ? dismissal({ pay, start, end, domestic: input.domestic, incidences: input.incidences, special: input.special, yearDays: input.yearDays, household, date: end })
      : null;

  const total = cents(monthAmount + currentLeave.total + pendingLeave.total + aguinaldoAmount + (dismissed?.total ?? 0));

  return {
    service,
    month: { from: monthFrom, to: end, worked: monthWorked, jornales: monthJornales, amount: monthAmount },
    leave: currentLeave,
    pendingLeave,
    aguinaldo: { current, lost: misconduct, pending, previous: owedBefore, amount: aguinaldoAmount },
    dismissal: dismissed,
    total,
  };
}

export type Settlement = ReturnType<typeof settle>;
