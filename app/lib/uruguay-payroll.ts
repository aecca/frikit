import incomeTaxJson from "../../data/uy/income-tax.json";
import laborJson from "../../data/uy/labor.json";
import { decimal, fraction, inForce, readData, today } from "./country-data";

const labor = readData("uy/labor.json", laborJson);

const incomeTax = readData("uy/income-tax.json", incomeTaxJson);

export type Household = {
  children: number;
  disabledChildren: number;
  childShare: number;
  spouse: boolean;
  otherDeductions: number;
};

export const noDependents: Household = { children: 0, disabledChildren: 0, childShare: 100, spouse: false, otherDeductions: 0 };

export type PayrollInput = Household & { gross: number; date?: string };

export type Contribution = { base: number; rate: number; amount: number };

export type TaxBracket = { from: number; to: number | null; rate: number; taxed: number; tax: number };

export type IncomeTax = {
  increase: { rate: number; amount: number };
  base: number;
  brackets: TaxBracket[];
  tax: number;
  deductions: { contributions: number; children: number; other: number; total: number; rate: number; amount: number };
  amount: number;
};

export type Payroll = {
  date: string;
  bpc: number;
  gross: number;
  pension: Contribution & { cap: number };
  fonasa: Contribution;
  frl: Contribution;
  irpf: IncomeTax;
  deductions: number;
  net: number;
};

export function cents(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function amount(value: number) {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function count(value: number) {
  return Math.floor(amount(value));
}

export function bpcOn(date: string) {
  return inForce(incomeTax.bpc, date).value;
}

function taxBrackets(base: number, bpc: number, rows: readonly { upTo: number | null; rate: number }[]) {
  const brackets: TaxBracket[] = [];
  let from = 0;
  for (const row of rows) {
    const to = row.upTo === null ? null : decimal(row.upTo * bpc);
    const taxed = cents(Math.min(base, to ?? base) - from);
    if (taxed <= 0) break;
    brackets.push({ from, to, rate: row.rate, taxed, tax: cents(taxed * fraction(row.rate)) });
    if (to === null) break;
    from = to;
  }
  return brackets;
}

function incomeTaxOf(gross: number, contributions: number, household: Household, bpc: number, date: string): IncomeTax {
  const increaseRule = inForce(incomeTax.increase, date).value;
  const increaseRate = gross > increaseRule.limitBpc * bpc ? increaseRule.rate : 0;
  const increase = cents(gross * fraction(increaseRate));
  const base = cents(gross + increase);
  const brackets = taxBrackets(base, bpc, inForce(incomeTax.monthlyBrackets, date).value);
  const tax = cents(brackets.reduce((sum, bracket) => sum + bracket.tax, 0));
  const childRule = inForce(incomeTax.childDeduction, date).value;
  const childBpc = count(household.children) * childRule.child + count(household.disabledChildren) * childRule.disabledChild;
  const children = cents((childBpc * bpc * fraction(Math.min(100, amount(household.childShare)))) / 12);
  const other = cents(amount(household.otherDeductions));
  const total = cents(contributions + children + other);
  const rateRule = inForce(incomeTax.deductionRate, date).value;
  const rate = gross <= rateRule.limitBpc * bpc ? rateRule.upTo : rateRule.above;
  const credit = cents(total * fraction(rate));
  return {
    increase: { rate: increaseRate, amount: increase },
    base,
    brackets,
    tax,
    deductions: { contributions, children, other, total, rate, amount: credit },
    amount: cents(Math.max(0, tax - credit)),
  };
}

export function fonasaRate(gross: number, household: Household, date: string) {
  const rule = inForce(labor.fonasa, date).value;
  const children = count(household.children) + count(household.disabledChildren) > 0;
  const rate = gross > rule.limitBpc * bpcOn(date) ? (children ? rule.aboveWithChildren : rule.above) : rule.upTo;
  return decimal(rate + (household.spouse ? rule.spouse : 0));
}

export function payroll(input: PayrollInput): Payroll {
  const date = input.date ?? today();
  const bpc = bpcOn(date);
  const gross = cents(amount(input.gross));
  const cap = inForce(labor.pensionCap, date).value;
  const pensionRate = inForce(labor.pension, date).value;
  const pensionBase = Math.min(gross, cap);
  const pension = { base: pensionBase, rate: pensionRate, cap, amount: cents(pensionBase * fraction(pensionRate)) };
  const healthRate = fonasaRate(gross, input, date);
  const fonasa = { base: gross, rate: healthRate, amount: cents(gross * fraction(healthRate)) };
  const frlRate = inForce(labor.frl, date).value;
  const frl = { base: gross, rate: frlRate, amount: cents(gross * fraction(frlRate)) };
  const contributions = cents(pension.amount + fonasa.amount + frl.amount);
  const irpf = incomeTaxOf(gross, contributions, input, bpc, date);
  const deductions = cents(contributions + irpf.amount);
  return { date, bpc, gross, pension, fonasa, frl, irpf, deductions, net: cents(gross - deductions) };
}
