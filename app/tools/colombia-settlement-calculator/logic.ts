import { currentValue, fraction, inForce, readData, startOf } from "~/lib/country-data";
import laborJson from "../../../data/co/labor.json";

export type Contract = "indefinite" | "fixed";

export const contracts: readonly Contract[] = ["indefinite", "fixed"];

const labor = readData("co/labor.json", laborJson);

const benefits = currentValue(labor.benefits);

const payDates = currentValue(labor.payDates);

export const dismissal = currentValue(labor.dismissal);

export const earlierDismissal = currentValue(labor.earlierDismissal);

export const transportRule = currentValue(labor.transportAllowance);

export const vacationDaysPerYear = currentValue(labor.vacationDays);

export const probationMonths = currentValue(labor.probationMonths);

export const interestRate = benefits.severanceInterest;

export const firstDay = startOf(labor.minimumWage[0]);

export function minimumWageOn(date: string) {
  return inForce(labor.minimumWage, date).value;
}

export function transportOn(date: string) {
  return inForce(labor.transportAllowance, date).value;
}

function parts(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

function lastDayOfMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function commercialDay(date: string) {
  const { year, month, day } = parts(date);
  return day === lastDayOfMonth(year, month) ? 30 : Math.min(day, 30);
}

export function days360(from: string, to: string) {
  if (to < from) return 0;
  const a = parts(from);
  const b = parts(to);
  return (b.year - a.year) * 360 + (b.month - a.month) * 30 + commercialDay(to) - commercialDay(from) + 1;
}

function nextDay(date: string) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

function later(a: string, b: string) {
  return a > b ? a : b;
}

function pesos(value: number) {
  return Math.round(value + Number.EPSILON);
}

function hundredths(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function premiumWindow(end: string) {
  const { year, month } = parts(end);
  const payBy = `${year}-${month <= 6 ? payDates.firstPremiumBy : payDates.secondPremiumBy}`;
  const opens = `${payBy.slice(0, 7)}-01`;
  return { payBy, asked: end >= opens && end <= payBy, received: end > payBy };
}

export function withinProbation(service: number) {
  return service <= probationMonths * 30;
}

export function dismissalDays(start: string, service: number, salary: number, minimumWage: number) {
  const laterYears = Math.max(0, service / 360 - 1);
  if (start <= earlierDismissal.on && days360(start, earlierDismissal.on) >= earlierDismissal.servedYears * 360) {
    const perYear = earlierDismissal.laterDays.reduce((found, [years, days]) => (service / 360 >= years ? days : found), 0);
    return earlierDismissal.firstYearDays + perYear * laterYears;
  }
  const [first, perYear] = salary >= dismissal.highFromMinimumWages * minimumWage ? dismissal.highDays : dismissal.days;
  return first + perYear * laterYears;
}

export type SettlementInput = {
  start: string;
  end: string;
  salary: number;
  dismissed: boolean;
  contract: Contract;
  agreedEnd: string | null;
  unpaidDays: number;
  vacationTaken: number;
  premiumPaid: boolean;
};

export function settle(input: SettlementInput) {
  const { start, end, salary } = input;
  const { year, month } = parts(end);
  const service = days360(start, end);
  const minimumWage = minimumWageOn(end);
  const transport = transportOn(end);
  const allowance = salary <= transport.upToMinimumWages * minimumWage ? transport.amount : 0;
  const base = salary + allowance;

  const severanceDays = days360(later(start, `${year}-01-01`), end);
  const severance = pesos((base * benefits.severanceMonths * severanceDays) / 360);
  const interest = pesos((severance * fraction(benefits.severanceInterest) * severanceDays) / 360);

  const timing = premiumWindow(end);
  const premiumPaid = timing.received || (timing.asked && input.premiumPaid);
  const premiumDays = premiumPaid ? 0 : days360(later(start, `${year}-${month <= 6 ? "01" : "07"}-01`), end);
  const premium = pesos((base * benefits.servicePremiumMonths * premiumDays) / 360);

  const earned = (vacationDaysPerYear * service) / 360;
  const vacationDays = Math.max(0, earned - Math.max(0, input.vacationTaken));
  const vacations = pesos((salary / 30) * vacationDays);

  const unpaidDays = Math.max(0, Math.floor(input.unpaidDays));
  const unpaid = pesos((salary / 30) * unpaidDays);
  const unpaidAllowance = pesos((allowance / 30) * unpaidDays);

  const left = input.contract === "fixed" && input.agreedEnd !== null && input.agreedEnd > end ? days360(nextDay(end), input.agreedEnd) : 0;
  const owedDays = !input.dismissed ? 0 : input.contract === "fixed" ? left : dismissalDays(start, service, salary, minimumWage);
  const dismissalPay = pesos((salary / 30) * owedDays);

  const total = severance + interest + premium + vacations + unpaid + unpaidAllowance + dismissalPay;

  return {
    service,
    minimumWage,
    allowance,
    base,
    severance: { days: severanceDays, amount: severance },
    interest,
    premium: { days: premiumDays, amount: premium, asked: timing.asked, paid: premiumPaid, payBy: timing.payBy },
    vacations: { days: hundredths(vacationDays), amount: vacations },
    unpaid: { days: unpaidDays, amount: unpaid, allowance: unpaidAllowance },
    dismissal: { days: hundredths(owedDays), amount: dismissalPay },
    previousYear: start < `${year}-01-01` && end <= `${year}-${payDates.severanceDepositBy}`,
    total,
  };
}
