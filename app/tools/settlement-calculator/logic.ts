import {
  cents,
  dismissalPay,
  familyAllowanceOn,
  type Health,
  healthBonus,
  lastDayOfMonth,
  probationMonths,
  type Regime,
  regimeShare,
  smallBusinessDismissal,
  vacationShare,
} from "~/lib/peru-labor";
import { calculateCts, type Period, periodOf, previousPeriod, timeWorked } from "../cts-calculator/logic";
import { calculateGratification, fullMonths, type Semester, semesterOf } from "../gratification-calculator/logic";

export type Reason = "resignation" | "dismissal";

export const reasons: readonly Reason[] = ["resignation", "dismissal"];

export type Pending = "july" | "december" | "may" | "november";

export type Span = { months: number; days: number };

export type SettlementInput = {
  start: string;
  end: string;
  salary: number;
  family: boolean;
  variable: number;
  regime: Regime;
  health: Health;
  reason: Reason;
  contractEnd: string | null;
  pendingDays: number;
  expiredDays: number;
  paid: boolean;
};

function parts(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

function dateOf(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function shiftDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function addMonths(date: string, count: number) {
  const { year, month, day } = parts(date);
  const index = year * 12 + month - 1 + count;
  const nextYear = Math.floor(index / 12);
  const nextMonth = (index % 12) + 1;
  return dateOf(nextYear, nextMonth, Math.min(day, lastDayOfMonth(nextYear, nextMonth)));
}

function later(a: string, b: string) {
  return a > b ? a : b;
}

export function serviceTime(from: string, to: string): Span {
  if (to < from) return { months: 0, days: 0 };
  const after = shiftDays(to, 1);
  const a = parts(from);
  const b = parts(after);
  let months = (b.year - a.year) * 12 + b.month - a.month;
  while (months > 0 && addMonths(from, months) > after) months -= 1;
  const days = Math.round((Date.parse(`${after}T00:00:00Z`) - Date.parse(`${addMonths(from, months)}T00:00:00Z`)) / 86_400_000);
  return { months, days };
}

function calendarParts(from: string, to: string) {
  const a = parts(from);
  const b = parts(to);
  const opens = a.day === 1;
  const closes = b.day === lastDayOfMonth(b.year, b.month);
  const span = (b.year - a.year) * 12 + b.month - a.month;
  if (span === 0) return opens && closes ? { whole: 1, loose: 0 } : { whole: 0, loose: b.day - a.day + 1 };
  return {
    whole: span - 1 + (opens ? 1 : 0) + (closes ? 1 : 0),
    loose: (opens ? 0 : lastDayOfMonth(a.year, a.month) - a.day + 1) + (closes ? 0 : b.day),
  };
}

export function completeMonths(from: string, to: string) {
  return to < from ? 0 : calendarParts(from, to).whole;
}

export function calendarTime(from: string, to: string): Span {
  if (to < from) return { months: 0, days: 0 };
  const { whole, loose } = calendarParts(from, to);
  return { months: whole + Math.floor(loose / 30), days: loose % 30 };
}

export function periodAt(date: string) {
  const { year, month } = parts(date);
  if (month >= 5 && month <= 10) return periodOf("november", year);
  return periodOf("may", month >= 11 ? year + 1 : year);
}

function semesterAt(date: string) {
  const { year, month } = parts(date);
  return semesterOf(month <= 6 ? "july" : "december", year);
}

function payMonthStart(semester: Semester) {
  return `${semester.year}-${semester.half === "july" ? "07" : "12"}-01`;
}

export function settle(input: SettlementInput) {
  const { start, end, regime, health } = input;
  const service = serviceTime(start, end);
  const eligible = service.months >= 1;
  const allowance = input.family ? familyAllowanceOn(end) : 0;
  const computable = cents(input.salary + allowance + input.variable);
  const share = regimeShare[regime];
  const regular = (semester: Semester) =>
    start > semester.to
      ? { gratification: 0, bonus: 0, total: 0 }
      : calculateGratification({ semester, salary: input.salary, family: input.family, variable: input.variable, months: fullMonths(start, semester), regime, health });
  const awaiting = (semester: Semester) => end >= payMonthStart(semester) && end <= semester.payBy;
  const received = (semester: Semester) => end > semester.payBy || (awaiting(semester) && input.paid);

  const semester = semesterAt(end);
  const decemberWindow = semester.half === "december" && awaiting(semester);
  const settledAlready = semester.half === "december" && received(semester);
  const lastMonthEnd = shiftDays(`${end.slice(0, 7)}-01`, -1);
  const truncatedBase = cents(input.salary + (input.family ? familyAllowanceOn(lastMonthEnd) : 0) + input.variable);
  const semesterMonths = completeMonths(later(start, semester.from), end);
  const truncated = (months: number) => (eligible && months >= 1 ? cents((truncatedBase * months * share) / 6) : 0);
  const gratification = truncated(settledAlready ? 0 : semesterMonths);
  const bonus = cents(gratification * healthBonus[health]);

  const july = semesterOf("july", parts(end).year);
  const julyWindow = awaiting(july);
  const julyRegular = julyWindow ? regular(july) : null;
  const julyOwed = julyRegular && !input.paid && julyRegular.total > 0 ? julyRegular : null;

  const period: Period = periodAt(end);
  const periodSemester = semesterOf(period.gratification, period.gratificationYear);
  const sixth = cents((received(periodSemester) ? regular(periodSemester).gratification : 0) / 6);
  const ctsComputable = cents(computable + sixth);
  const ctsTime = calendarTime(later(start, period.from), end);
  const ctsByMonths = eligible ? cents((ctsComputable / 12) * ctsTime.months * share) : 0;
  const ctsByDays = eligible ? cents((ctsComputable / 360) * ctsTime.days * share) : 0;
  const cts = cents(ctsByMonths + ctsByDays);

  const previous = previousPeriod(period);
  const depositWindow = end <= previous.payBy && start <= previous.to;
  const previousWorked = timeWorked(start, previous);
  const previousCts = depositWindow
    ? calculateCts({
        period: previous,
        salary: input.salary,
        family: input.family,
        variable: input.variable,
        gratification: regular(semesterOf(previous.gratification, previous.gratificationYear)).gratification,
        months: previousWorked.months,
        days: previousWorked.days,
        regime,
      }).total
    : 0;
  const previousOwed = previousCts > 0 && !input.paid ? { amount: previousCts, period: previous } : null;

  const record: Span = { months: service.months > 0 && service.months % 12 === 0 && service.days === 0 ? 12 : service.months % 12, days: service.days };
  const vacations = eligible
    ? cents(cents((computable / 12) * record.months * vacationShare[regime]) + cents((computable / 360) * record.days * vacationShare[regime]))
    : 0;
  const pendingDays = Math.max(0, Math.floor(input.pendingDays));
  const expiredDays = Math.min(pendingDays, Math.max(0, Math.floor(input.expiredDays)));
  const pending = cents((computable / 30) * pendingDays);
  const expired = cents((computable / 30) * expiredDays);

  const probation = service.months < probationMonths;
  const severance = input.reason === "dismissal" && !probation ? severanceFor(input, computable, service) : 0;

  const pendingKind: Pending | null =
    julyWindow && (julyRegular?.total ?? 0) > 0
      ? "july"
      : decemberWindow && truncated(semesterMonths) > 0
        ? "december"
        : previousCts > 0
          ? previous.deposit
          : null;

  const total = cents(
    cts +
      (previousOwed?.amount ?? 0) +
      gratification +
      bonus +
      (julyOwed?.total ?? 0) +
      vacations +
      pending +
      expired +
      severance,
  );

  return {
    service,
    eligible,
    probation,
    computable,
    cts: { amount: cts, time: ctsTime, sixth },
    previousCts: previousOwed,
    gratification: { amount: gratification, months: settledAlready ? 0 : semesterMonths, bonus },
    july: julyOwed ? { amount: julyOwed.gratification, bonus: julyOwed.bonus } : null,
    vacations: { amount: vacations, time: record },
    pending: { days: pendingDays, amount: pending },
    expired: { days: expiredDays, amount: expired },
    severance,
    pendingKind,
    total,
  };
}

function severanceFor(input: SettlementInput, base: number, service: Span) {
  if (input.regime === "general") {
    const cap = dismissalPay.maxPays * base;
    if (input.contractEnd && input.contractEnd > input.end) {
      const left = serviceTime(shiftDays(input.end, 1), input.contractEnd);
      return cents(Math.min(cap, dismissalPay.paysPerYear * base * (left.months + left.days / 30)));
    }
    return cents(Math.min(cap, dismissalPay.paysPerYear * base * (service.months / 12 + service.days / 360)));
  }
  const { daysPerYear, maxDays } = smallBusinessDismissal[input.regime];
  return cents((base / 30) * Math.min(maxDays, (daysPerYear * service.months) / 12));
}
