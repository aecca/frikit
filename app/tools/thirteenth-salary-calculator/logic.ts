import { cents, dependentDeduction, inssOn, irrfOn, thirteenthMonths, thirteenthRules } from "~/lib/brazil-labor";
import { fraction } from "~/lib/country-data";

export type ThirteenthInput = {
  year: number;
  start: string | null;
  salary: number;
  variable: number;
  dependents: number;
};

const advanceShare = fraction(thirteenthRules.advanceShare);

export function startsAfter(year: number, start: string | null) {
  return start !== null && start > `${year}-12-31`;
}

export function hiredOn(year: number, start: string | null) {
  return start !== null && start >= `${year}-01-01` ? start : null;
}

function twelfths(year: number, hired: string | null, end: string, minDays: number) {
  if (hired === null) return 12;
  return startsAfter(year, hired) ? 0 : thirteenthMonths(hired, end, minDays);
}

export function thirteenth(input: ThirteenthInput) {
  const pay = input.salary + input.variable;
  const hired = hiredOn(input.year, input.start);
  const advanceBy = `${input.year}-${thirteenthRules.advanceBy}`;
  const months = twelfths(input.year, hired, `${input.year}-12-31`, thirteenthRules.minDaysInMonth);
  const advanceMonths = twelfths(input.year, hired, advanceBy, thirteenthRules.advanceMinDaysInMonth);
  const gross = cents((pay / 12) * months);
  const advance = cents(hired === null ? pay * advanceShare : (pay / 12) * advanceMonths * advanceShare);
  const inss = cents(inssOn(gross));
  const irrf = irrfOn(gross, inss + input.dependents * dependentDeduction);
  const net = cents(gross - inss - irrf);
  return {
    year: input.year,
    months,
    gross,
    first: { months: advanceMonths, amount: advance, payBy: advanceBy },
    second: { amount: cents(net - advance), payBy: `${input.year}-${thirteenthRules.payBy}` },
    inss,
    irrf,
    net,
  };
}
