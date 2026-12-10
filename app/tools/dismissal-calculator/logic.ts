import { inProbation, probationMonths, type Reason, settle, workerNoticeDays } from "~/lib/argentina-labor";
import { currentValue, type Entry, inForce, readData, startOf, today } from "~/lib/country-data";
import {
  type Incidences,
  incidenceOptions,
  type PayKind,
  payKinds,
  periodAt,
  previousPeriod,
  rules as uruguayRules,
  type Special,
  specials,
  settle as uruguaySettle,
  type Reason as UruguayReason,
} from "~/lib/uruguay-labor";
import { noDependents } from "~/lib/uruguay-payroll";
import argentinaLabor from "../../../data/ar/labor.json";
import uruguayLabor from "../../../data/uy/labor.json";

export type Country = "AR" | "UY";

export const countries: readonly Country[] = ["AR", "UY"];

const labor = readData("ar/labor.json", argentinaLabor);

const exitRules: readonly (readonly Entry<unknown>[])[] = [labor.sac, labor.vacations, labor.notice, labor.severance, labor.probationMonths];

function latest(days: readonly string[]) {
  return days.reduce((found, day) => (day > found ? day : found));
}

const argentinaReasons: readonly Reason[] = ["dismissal", "resignation"];

export const argentina = {
  reasons: argentinaReasons,
  firstDay: latest(exitRules.map((entries) => startOf(inForce(entries, today())))),
  probationMonths,
  workerNoticeDays,
  sac: currentValue(labor.sac),
  vacations: currentValue(labor.vacations),
  notice: currentValue(labor.notice),
  severance: currentValue(labor.severance),
};

export type ArgentinaReason = Reason;

export type ArgentinaInput = {
  reason: Reason;
  start: string;
  end: string;
  salary: number;
  bestSalary: number | null;
  semesterSalary: number | null;
  cap: number | null;
  noticeGiven: boolean;
  unregistered: boolean;
  pendingVacationDays: number;
};

export function settleArgentina(input: ArgentinaInput) {
  return settle({
    reason: input.reason,
    start: input.start,
    end: input.end,
    monthlySalary: input.salary,
    bestSalary: input.bestSalary,
    bestSemesterSalary: input.semesterSalary,
    cap: input.cap,
    noticeGiven: input.reason === "dismissal" && input.noticeGiven,
    probationMonths: input.unregistered ? 0 : null,
    pendingVacationDays: input.pendingVacationDays,
  });
}

export type ArgentinaSettlement = ReturnType<typeof settleArgentina>;

export function asksRegistration(reason: Reason, start: string, end: string) {
  return reason === "dismissal" && start <= end && inProbation(start, end);
}

const uyLabor = readData("uy/labor.json", uruguayLabor);

const uruguayToday: readonly (readonly Entry<unknown>[])[] = [
  uyLabor.aguinaldo,
  uyLabor.leave,
  uyLabor.dayWorker,
  uyLabor.vacationPay,
  uyLabor.dismissal,
  uyLabor.dayWorkerDismissal,
  uyLabor.domesticDismissal,
  uyLabor.illnessDismissal,
  uyLabor.accidentDismissal,
  uyLabor.pregnancyDismissal,
  uyLabor.harassmentDismissal,
];

const uruguayByYear: readonly (readonly Entry<unknown>[])[] = [uyLabor.aguinaldoPayBy];

const uruguayReasons: readonly UruguayReason[] = ["dismissal", "resignation", "misconduct"];

export const uruguay = {
  reasons: uruguayReasons,
  payKinds,
  specials,
  incidenceOptions,
  firstDay: latest([...uruguayToday.map((entries) => startOf(inForce(entries, today()))), ...uruguayByYear.map((entries) => startOf(entries[0]))]),
  rules: uruguayRules,
  aguinaldo: currentValue(uyLabor.aguinaldo),
  leave: currentValue(uyLabor.leave),
  dayWorker: currentValue(uyLabor.dayWorker),
  dayWorkerDismissal: currentValue(uyLabor.dayWorkerDismissal),
};

export type { Incidences, PayKind, Special, UruguayReason };

export type UruguayInput = {
  reason: UruguayReason;
  start: string;
  end: string;
  payKind: PayKind;
  pay: number;
  variable: number;
  daysPerWeek: number;
  domestic: boolean;
  special: Special;
  incidences: Incidences;
  pendingLeaveDays: number;
  aguinaldoPaid: boolean;
  children: number;
  spouse: boolean;
  monthDays: number | null;
  halfDays: number | null;
  yearDays: number | null;
};

export function settleUruguay(input: UruguayInput) {
  const daily = input.payKind === "daily";
  return uruguaySettle({
    pay: daily ? { kind: "daily", wage: input.pay, variable: input.variable, daysPerWeek: input.daysPerWeek } : { kind: "monthly", salary: input.pay, variable: input.variable },
    start: input.start,
    end: input.end,
    reason: input.reason,
    domestic: input.domestic,
    special: input.special,
    incidences: input.incidences,
    pendingLeaveDays: input.pendingLeaveDays,
    aguinaldoPaid: input.aguinaldoPaid,
    monthDays: input.monthDays ?? undefined,
    halfDays: input.halfDays ?? undefined,
    civilYearDays: input.yearDays ?? undefined,
    household: { ...noDependents, children: input.children, spouse: input.spouse },
  });
}

export type UruguaySettlement = ReturnType<typeof settleUruguay>;

function later(a: string, b: string) {
  return a > b ? a : b;
}

export function pendingHalf(start: string, end: string) {
  const previous = previousPeriod(periodAt(end));
  return start <= end && end <= previous.payBy && start <= previous.to ? previous : null;
}

export function countedFrom(start: string, end: string) {
  return { month: later(`${end.slice(0, 7)}-01`, start), half: later(periodAt(end).from, start), year: later(`${end.slice(0, 4)}-01-01`, start) };
}
