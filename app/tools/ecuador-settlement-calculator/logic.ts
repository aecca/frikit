import {
  type Bonus,
  basicWageOn,
  bonusPeriod,
  cents,
  desahucioShare,
  dismissalRule,
  noNoticeDays,
  periodYearAt,
  type Region,
  reserveFund,
  vacationRule,
} from "~/lib/ecuador-labor";
import { type Mode, portion } from "../ecuador-bonus-calculator/logic";
import { calendarTime, serviceTime, type Span } from "../settlement-calculator/logic";
import { balanceDays } from "../termination-calculator/logic";

export type Reason = "resignation" | "agreement" | "dismissal" | "term" | "cause" | "abandonment";

export const reasons: readonly Reason[] = ["resignation", "agreement", "dismissal", "term", "cause", "abandonment"];

const bonusReasons: readonly Reason[] = ["resignation", "agreement", "dismissal", "term"];

export function paysBonus(reason: Reason) {
  return bonusReasons.includes(reason);
}

export type SettlementInput = {
  start: string;
  end: string;
  salary: number;
  variable: number;
  reason: Reason;
  region: Region;
  mode: Mode;
  unusedDays: number;
  unpaidFundMonths: number;
  paid: boolean;
};

function later(a: string, b: string) {
  return a > b ? a : b;
}

function addMonths(date: string, count: number) {
  const [year, month, day] = date.split("-").map(Number);
  const index = year * 12 + month - 1 + count;
  const targetYear = Math.floor(index / 12);
  const targetMonth = (index % 12) + 1;
  const last = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

function yearsOfService(span: Span) {
  return span.months / 12 + span.days / 360;
}

function bonusOwed(bonus: Bonus, input: SettlementInput, pay: number, lastDays: number) {
  const { start, end, region, mode } = input;
  const year = periodYearAt(bonus, region, end);
  const current = bonusPeriod(bonus, region, year);
  const previous = bonusPeriod(bonus, region, year - 1);
  const perYear = (on: string) => (bonus === "thirteenth" ? pay : basicWageOn(on));
  const time = calendarTime(later(start, current.from), end);
  const amount = mode === "monthly" ? portion(perYear(end), { months: 0, days: lastDays }) : portion(perYear(end), time);
  const pending = mode === "accumulated" && end <= previous.payBy && start <= previous.to;
  const pendingAmount = pending ? portion(perYear(previous.payBy), calendarTime(later(start, previous.from), previous.to)) : 0;
  return {
    amount,
    time: mode === "accumulated" ? time : null,
    wage: bonus === "fourteenth" ? perYear(end) : null,
    pending: pendingAmount > 0 ? { year: previous.year, amount: pendingAmount } : null,
  };
}

export function dismissalMonths(service: Span) {
  const years = Math.floor(service.months / 12) + (service.months % 12 > 0 || service.days > 0 ? 1 : 0);
  return years <= dismissalRule.minUpToYears ? dismissalRule.minMonths : Math.min(dismissalRule.maxMonths, years);
}

export function vacationDaysIn(serviceYear: number) {
  return vacationRule.days + Math.min(vacationRule.maxExtraDays, Math.max(0, serviceYear - vacationRule.extraAfterYears));
}

export function settle(input: SettlementInput) {
  const { start, end, reason } = input;
  const pay = cents(input.salary + input.variable);
  const daily = pay / 30;
  const service = serviceTime(start, end);

  const lastDays = balanceDays(start, end);
  const salary = cents((input.salary / 30) * lastDays);

  const thirteenth = bonusOwed("thirteenth", input, pay, lastDays);
  const fourteenth = bonusOwed("fourteenth", input, pay, lastDays);
  const pendingBonus = thirteenth.pending ? { bonus: "thirteenth" as const, ...thirteenth.pending } : fourteenth.pending ? { bonus: "fourteenth" as const, ...fourteenth.pending } : null;
  const pendingOwed = pendingBonus && !input.paid ? pendingBonus.amount : 0;

  const fullYear = service.months > 0 && service.months % 12 === 0 && service.days === 0;
  const record: Span = fullYear ? { months: 12, days: 0 } : { months: service.months % 12, days: service.days };
  const serviceYear = Math.floor(service.months / 12) + (fullYear ? 0 : 1);
  const yearDays = vacationDaysIn(serviceYear);
  const share = (record.months * 30 + record.days) / 360;
  const vacations = cents(((pay * 12) / vacationRule.earningsShare) * share + daily * (yearDays - vacationRule.days) * share);
  const unusedDays = Math.max(0, Math.floor(input.unusedDays));
  const unused = cents(daily * unusedDays);

  const anniversary = addMonths(start, reserveFund.afterMonths);
  const fundDays = anniversary <= end ? balanceDays(later(start, anniversary), end) : 0;
  const fund = cents(reserveFund.rate * (input.salary / 30) * fundDays);
  const unpaidMonths = Math.min(Math.max(0, service.months - reserveFund.afterMonths), Math.max(0, Math.floor(input.unpaidFundMonths)));
  const unpaidFund = cents(reserveFund.rate * pay * unpaidMonths);

  const desahucio = paysBonus(reason) ? cents(desahucioShare * pay * yearsOfService(service)) : 0;
  const severanceMonths = reason === "dismissal" ? dismissalMonths(service) : 0;
  const severance = cents(pay * severanceMonths);

  const earned = cents(salary + thirteenth.amount + fourteenth.amount + pendingOwed + vacations + unused + fund + unpaidFund + desahucio + severance);
  const noNotice = reason === "abandonment" ? cents(Math.min(daily * noNoticeDays, earned)) : 0;

  return {
    service,
    pay,
    salary: { days: lastDays, amount: salary },
    thirteenth: { amount: thirteenth.amount, time: thirteenth.time },
    fourteenth: { amount: fourteenth.amount, time: fourteenth.time, wage: fourteenth.wage ?? 0 },
    pendingBonus,
    pendingOwed,
    vacations: { days: yearDays, time: record, amount: vacations },
    unused: { days: unusedDays, amount: unused },
    reserveFund: { days: fundDays, amount: fund },
    unpaidReserveFund: { months: unpaidMonths, amount: unpaidFund },
    desahucio,
    severance: { months: severanceMonths, amount: severance },
    noNotice,
    total: cents(earned - noNotice),
  };
}
