import { currentValue, fraction, readData } from "~/lib/country-data";
import laborJson from "../../../data/br/labor.json";
import { serviceTime } from "../settlement-calculator/logic";

export type Reason = "dismissal" | "resignation" | "agreement" | "cause" | "term";

export const reasons: readonly Reason[] = ["dismissal", "resignation", "agreement", "cause", "term"];

export type Notice = "worked" | "paid";

export const notices: readonly Notice[] = ["paid", "worked"];

export function defaultNotice(reason: Reason): Notice {
  return reason === "resignation" ? "worked" : "paid";
}

export type TerminationInput = {
  start: string;
  end: string;
  salary: number;
  variable: number;
  reason: Reason;
  notice: Notice;
  fgts: number | null;
  expiredDays: number;
  doubleDays: number;
};

const labor = readData("br/labor.json", laborJson);

const fgtsRules = currentValue(labor.fgts);

const noticeRules = currentValue(labor.notice);

const vacationRules = currentValue(labor.vacations);

const thirteenthRules = currentValue(labor.thirteenthSalary);

const vacationPay = 1 + vacationRules.bonus[0] / vacationRules.bonus[1];

const fineRates: Record<Reason, number> = { dismissal: fraction(fgtsRules.dismissalFine), agreement: fraction(fgtsRules.agreementFine), resignation: 0, cause: 0, term: 0 };

function round(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function lastDayOf(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function parts(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

function shiftDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

export function noticeDays(start: string, end: string) {
  return Math.min(noticeRules.maxDays, noticeRules.days + noticeRules.extraDaysPerYear * Math.floor(serviceTime(start, end).months / 12));
}

export function balanceDays(start: string, end: string) {
  const { year, month, day } = parts(end);
  const monthStart = `${end.slice(0, 7)}-01`;
  if (start > monthStart) return Math.min(30, day - parts(start).day + 1);
  return day === lastDayOf(year, month) ? 30 : Math.min(30, day);
}

export function thirteenthMonths(start: string, end: string) {
  const { year, month: lastMonth, day: lastDay } = parts(end);
  const from = start > `${year}-01-01` ? start : `${year}-01-01`;
  const { month: firstMonth, day: firstDay } = parts(from);
  let months = 0;
  for (let month = firstMonth; month <= lastMonth; month += 1) {
    const opens = month === firstMonth ? firstDay : 1;
    const closes = month === lastMonth ? lastDay : lastDayOf(year, month);
    if (closes - opens + 1 >= thirteenthRules.minDaysInMonth) months += 1;
  }
  return months;
}

export function thirteenths(start: string, end: string, projected: string) {
  const endYear = Number(end.slice(0, 4));
  const projectedYear = Number(projected.slice(0, 4));
  const owed: { year: number; months: number }[] = [];
  if (end < `${endYear}-${thirteenthRules.payBy}`) owed.push({ year: endYear, months: thirteenthMonths(start, projectedYear > endYear ? `${endYear}-12-31` : projected) });
  if (projectedYear > endYear) owed.push({ year: projectedYear, months: thirteenthMonths(start, projected) });
  return owed.filter((entry) => entry.months > 0);
}

export function vacationMonths(start: string, end: string, projected: string) {
  const worked = serviceTime(start, end);
  const done = Math.floor((worked.months - (worked.days === 0 ? 1 : 0)) / 12) * 12;
  const { months, days } = serviceTime(start, projected);
  return Math.max(0, months - done + (days >= vacationRules.minDaysInMonth ? 1 : 0));
}

export function settle(input: TerminationInput) {
  const pay = input.salary + input.variable;
  const daily = pay / 30;
  const service = serviceTime(input.start, input.end);
  const fullNotice = noticeDays(input.start, input.end);
  const employerNotice = input.reason === "dismissal" || input.reason === "agreement";
  const paidNoticeDays = employerNotice && input.notice === "paid" ? (input.reason === "agreement" ? fullNotice * fraction(noticeRules.agreementShare) : fullNotice) : 0;
  const projected = shiftDays(input.end, Math.floor(paidNoticeDays));

  const balanceCount = balanceDays(input.start, input.end);
  const balance = round((input.salary / 30) * balanceCount);
  const noticePay = round(daily * paidNoticeDays);
  const proportional = input.reason !== "cause";
  const thirteenthParts = proportional ? thirteenths(input.start, input.end, projected).map((entry) => ({ ...entry, amount: round((pay / 12) * entry.months) })) : [];
  const thirteenth = round(thirteenthParts.reduce((sum, entry) => sum + entry.amount, 0));
  const vacationCount = proportional ? vacationMonths(input.start, input.end, projected) : 0;
  const vacations = round(((pay * vacationCount) / 12) * vacationPay);
  const expiredDays = Math.max(0, Math.floor(input.expiredDays));
  const doubleDays = Math.min(expiredDays, Math.max(0, Math.floor(input.doubleDays)));
  const expired = round(daily * (expiredDays + doubleDays) * vacationPay);

  const rate = fineRates[input.reason];
  const fine = rate > 0 && input.fgts !== null ? round(rate * (input.fgts + fraction(fgtsRules.deposit) * (balance + noticePay + thirteenth))) : 0;
  const earned = round(balance + noticePay + thirteenth + vacations + expired + fine);
  const discount = input.reason === "resignation" && input.notice === "paid" ? round(Math.min(pay, earned)) : 0;

  return {
    service,
    projected,
    notice: { days: paidNoticeDays, amount: noticePay, full: fullNotice },
    balance: { days: balanceCount, amount: balance },
    thirteenth: thirteenthParts,
    vacations: { months: vacationCount, amount: vacations },
    expired: { days: expiredDays, double: doubleDays, amount: expired },
    fine: { rate, amount: fine, missing: rate > 0 && input.fgts === null },
    discount,
    total: round(earned - discount),
  };
}
