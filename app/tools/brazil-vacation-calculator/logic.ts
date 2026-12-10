import { cents, dependentDeduction, inssOn, irrfOn, thirteenthRules, vacationRules } from "~/lib/brazil-labor";
import { fraction } from "~/lib/country-data";

export type VacationInput = {
  salary: number;
  variable: number;
  absences: number;
  soldDays: number;
  advance: boolean;
  dependents: number;
  start: string | null;
};

const fullDays = vacationRules.daysByAbsences[0].days;

export const mostAbsences = vacationRules.daysByAbsences[vacationRules.daysByAbsences.length - 1].upTo;

export function vacationDays(absences: number) {
  return vacationRules.daysByAbsences.find((row) => absences <= row.upTo)?.days ?? 0;
}

export function sellableDays(days: number) {
  const [parts, of] = vacationRules.abono;
  return Math.floor((days * parts) / of);
}

function third(amount: number) {
  const [parts, of] = vacationRules.bonus;
  return cents((amount * parts) / of);
}

function shiftDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

export function vacationPay(input: VacationInput) {
  const pay = input.salary + input.variable;
  const days = vacationDays(input.absences);
  const restDays = days - input.soldDays;
  const vacation = cents((pay * restDays) / fullDays);
  const bonus = third(vacation);
  const abono = cents((pay * input.soldDays) / fullDays);
  const abonoBonus = third(abono);
  const advance = input.advance ? cents(pay * fraction(thirteenthRules.advanceShare)) : 0;
  const inss = cents(inssOn(cents(vacation + bonus)));
  const irrf = irrfOn(cents(vacation + bonus + abonoBonus), inss + input.dependents * dependentDeduction);
  return {
    days,
    restDays,
    soldDays: input.soldDays,
    vacation,
    bonus,
    abono,
    abonoBonus,
    advance,
    inss,
    irrf,
    total: cents(vacation + bonus + abono + abonoBonus + advance - inss - irrf),
    start: input.start,
    end: input.start === null ? null : shiftDays(input.start, restDays - 1),
    payBy: input.start === null ? null : shiftDays(input.start, -vacationRules.payDaysBefore),
  };
}
