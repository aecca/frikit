import taxJson from "../../data/br/income-tax.json";
import laborJson from "../../data/br/labor.json";
import { currentValue, fraction, readData } from "./country-data";

const labor = readData("br/labor.json", laborJson);

const tax = readData("br/income-tax.json", taxJson);

export const vacationRules = currentValue(labor.vacations);

export const thirteenthRules = currentValue(labor.thirteenthSalary);

export const dependentDeduction = currentValue(tax.dependentDeduction);

export function cents(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function inssOn(pay: number) {
  const rows = currentValue(labor.inss);
  let remaining = Math.min(pay, rows[rows.length - 1].upTo ?? Infinity);
  if (remaining <= 0) return 0;
  let previous = 0;
  let total = 0;
  for (const row of rows) {
    const upTo = row.upTo ?? Infinity;
    const span = Math.min(remaining, upTo - previous);
    if (span <= 0) break;
    total += span * fraction(row.rate);
    remaining -= span;
    previous = upTo;
  }
  return total;
}

function taxReduction(taxable: number) {
  const rule = currentValue(tax.reduction);
  if (taxable <= rule.fullUpTo) return rule.fullMax;
  if (taxable <= rule.partialUpTo) return Math.max(0, rule.partialAmount - rule.partialRate * taxable);
  return 0;
}

export function irrfOn(taxable: number, deductions: number) {
  const base = Math.max(0, taxable - Math.max(deductions, currentValue(tax.simplifiedDiscount)));
  const table = currentValue(tax.monthlyWithholding);
  const row = table.find((candidate) => candidate.upTo === null || base <= candidate.upTo) ?? table[table.length - 1];
  const tableTax = cents(Math.max(0, base * fraction(row.rate) - row.deduction));
  return cents(tableTax - Math.min(tableTax, taxReduction(taxable)));
}

function lastDayOf(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function parts(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

export function thirteenthMonths(start: string, end: string, minDays = thirteenthRules.minDaysInMonth) {
  const { year, month: lastMonth, day: lastDay } = parts(end);
  const from = start > `${year}-01-01` ? start : `${year}-01-01`;
  const { month: firstMonth, day: firstDay } = parts(from);
  let months = 0;
  for (let month = firstMonth; month <= lastMonth; month += 1) {
    const opens = month === firstMonth ? firstDay : 1;
    const closes = month === lastMonth ? lastDay : lastDayOf(year, month);
    if (closes - opens + 1 >= minDays) months += 1;
  }
  return months;
}
