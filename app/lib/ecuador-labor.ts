import incomeTaxJson from "../../data/ec/income-tax.json";
import laborJson from "../../data/ec/labor.json";
import { currentValue, fraction, inForce, readData, startOf, today } from "./country-data";

export type Region = "sierra" | "costa";

export const regions: readonly Region[] = ["sierra", "costa"];

export type Bonus = "thirteenth" | "fourteenth";

export const bonuses: readonly Bonus[] = ["thirteenth", "fourteenth"];

export type PayPeriod = { year: number; from: string; to: string; payBy: string };

const labor = readData("ec/labor.json", laborJson);

const tax = readData("ec/income-tax.json", incomeTaxJson);

export const firstCoveredYear = Number(startOf(labor.basicWage[0]).slice(0, 4));

export const vacationRule = currentValue(labor.vacations);

export const trialDays = currentValue(labor.trialDays);

export const noticeDays = currentValue(labor.noticeDays);

export const desahucioShare = fraction(currentValue(labor.desahucioBonus));

export const dismissalRule = currentValue(labor.dismissal);

export const noNoticeDays = currentValue(labor.noNoticeDays);

const reserve = currentValue(labor.reserveFund);

export const reserveFund = { rate: fraction(reserve.rate), percent: reserve.rate, afterMonths: reserve.afterMonths };

export const iessRate = currentValue(labor.iessPersonal);

const payRules = { thirteenth: currentValue(labor.thirteenthPay), fourteenth: currentValue(labor.fourteenthPay) };

export function cents(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function basicWageOn(date: string) {
  return inForce(labor.basicWage, date).value;
}

export function ruleOf(bonus: Bonus, region: Region) {
  return bonus === "thirteenth" ? payRules.thirteenth : payRules.fourteenth[region];
}

function dayBefore(date: string) {
  return new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

export function bonusPeriod(bonus: Bonus, region: Region, year: number): PayPeriod {
  const rule = ruleOf(bonus, region);
  return { year, from: `${year - 1}-${rule.periodStart}`, to: dayBefore(`${year}-${rule.periodStart}`), payBy: `${year}-${rule.payBy}` };
}

export function basicWageSegments(from: string, to: string) {
  const starts = labor.basicWage.map(startOf).filter((start) => start > from && start <= to);
  const bounds = [from, ...starts];
  return bounds.map((start, index) => ({ from: start, to: index + 1 < bounds.length ? dayBefore(bounds[index + 1]) : to, wage: basicWageOn(start) }));
}

export function periodYearAt(bonus: Bonus, region: Region, date: string) {
  const year = Number(date.slice(0, 4));
  return date >= `${year}-${ruleOf(bonus, region).periodStart}` ? year + 1 : year;
}

export function upcomingYear(bonus: Bonus, region: Region, date: string) {
  const year = periodYearAt(bonus, region, date);
  return date <= bonusPeriod(bonus, region, year - 1).payBy ? year - 1 : year;
}

export type Concept = "iess" | "incomeTax";

export type Deduction = { concept: Concept; amount: number; rate: number };

export type NetSalaryInput = {
  gross: number;
  dependents?: number;
  expenses?: number;
  disability?: boolean;
  date?: string;
};

function share(part: number, whole: number) {
  return whole > 0 ? cents((part / whole) * 100) : 0;
}

export function incomeTaxOf(annualIncome: number, date: string) {
  const table = inForce(tax.brackets, date);
  const income = Math.max(0, annualIncome);
  const bracket = table.value.reduce((found, row) => (row.over < income ? row : found), table.value[0]);
  return { year: table.year, bracket, tax: cents(bracket.baseTax + ((income - bracket.over) * bracket.rate) / 100) };
}

export function expensesRebate(expenses: number, dependents: number, disability: boolean, date: string) {
  const rules = inForce(tax.personalExpenses, date).value;
  const basket = inForce(tax.basicBasket, date);
  const counts = rules.basketsByDependents;
  const baskets = disability ? rules.disabilityBaskets : counts[Math.min(Math.max(0, Math.floor(dependents)), counts.length - 1)];
  const limit = cents(basket.value * baskets);
  const counted = Math.min(Math.max(0, expenses), limit);
  return { basket: basket.value, basketYear: basket.year, baskets, limit, counted, rate: rules.rebate, rebate: cents(counted * fraction(rules.rebate)) };
}

export function netSalary(input: NetSalaryInput) {
  const date = input.date ?? today();
  const gross = cents(Math.max(0, Number.isFinite(input.gross) ? input.gross : 0));
  const iess = cents(gross * fraction(iessRate));
  const taxableIncome = cents((gross - iess) * 12);
  const { year, bracket, tax: yearTax } = incomeTaxOf(taxableIncome, date);
  const rebate = expensesRebate(input.expenses ?? 0, input.dependents ?? 0, input.disability ?? false, date);
  const appliedRebate = Math.min(yearTax, rebate.rebate);
  const yearDue = cents(yearTax - appliedRebate);
  const withholding = inForce(tax.withholding, date).value;
  const monthly = cents(yearDue / withholding.months);
  const withheld = Number(date.slice(5, 7)) >= withholding.firstMonth;
  const incomeTax = withheld ? monthly : 0;
  const deductions: Deduction[] = [
    { concept: "iess", amount: iess, rate: iessRate },
    { concept: "incomeTax", amount: incomeTax, rate: share(incomeTax, gross) },
  ];
  const totalDeductions = cents(iess + incomeTax);
  return {
    date,
    gross,
    deductions,
    totalDeductions,
    net: cents(gross - totalDeductions),
    incomeTax: {
      year,
      taxableIncome,
      bracket: { over: bracket.over, baseTax: bracket.baseTax, rate: bracket.rate },
      tax: yearTax,
      expenses: { ...rebate, rebate: appliedRebate },
      due: yearDue,
      monthly,
      months: withholding.months,
      firstMonth: withholding.firstMonth,
      withheld,
    },
  };
}
