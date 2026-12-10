import type { AgentTool } from "~/lib/agent";
import { inputReader } from "~/lib/agent-input";
import { dependentDeduction, thirteenthRules, vacationRules } from "~/lib/brazil-labor";
import type { Lang } from "~/lib/paths";
import { mostAbsences, sellableDays, vacationDays, vacationPay } from "./logic";

const bands = vacationRules.daysByAbsences.map((row) => `${row.days} days up to ${row.upTo}`).join(", ");

const fullDays = vacationDays(0);

const advanceMonth = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, thirteenthRules.vacationAdvanceMonth - 1, 1)));

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "calculate_brazil_vacation_pay",
      description: `Works out vacation pay in Brazil (férias) under the current CLT rules, like this page. The calendar days of vacation depend on unjustified absences in the 12-month period: ${bands}, and none past ${mostAbsences}. Each day pays a ${fullDays}th of the monthly pay, the salary plus the average variable pay, plus a third (terço constitucional). The worker may sell up to a third of the days (abono pecuniário), paid the same way plus a third, asked for up to ${vacationRules.abonoRequestDays} days before the 12-month period ends; the abono has no INSS or income tax, and its third has income tax only. It can add the first installment of this year's 13th salary, ${thirteenthRules.advanceShare} % of the monthly pay with no deductions, when the worker asked for it in ${advanceMonth}. INSS is on the vacation pay and its third by the current bands up to the ceiling. IRRF is on those plus the third of the abono, apart from the month's pay, less INSS and R$ ${dependentDeduction} per dependent, or less the simplified discount when that is larger, minus the current reduction for lower incomes. Everything is paid up to ${vacationRules.payDaysBefore} days before the vacation starts. Amounts are in reais (R$), rounded to cents. Returns days, the vacation days earned; restDays, the days taken; soldDays; vacation; bonus, the third on vacation; abono; abonoBonus, the third on the abono; thirteenthAdvance; inss; irrf; total, what is paid after both; and start, end (the last day of vacation) and payBy, the payment deadline, all null without start.`,
      input: {
        type: "object",
        properties: {
          salary: { type: "number", minimum: 0, description: "Gross monthly salary in reais (R$), like 3000." },
          variablePay: {
            type: "number",
            minimum: 0,
            default: 0,
            description: "The monthly average of commissions, overtime and other variable pay in the 12 months before the vacation, in reais.",
          },
          absences: {
            type: "integer",
            minimum: 0,
            maximum: mostAbsences,
            default: 0,
            description: "Unjustified absences in the 12-month period that earned the vacation.",
          },
          soldDays: {
            type: "integer",
            minimum: 0,
            default: 0,
            description: "Vacation days sold as abono pecuniário, at most a third of the vacation days.",
          },
          advanceThirteenth: {
            type: "boolean",
            default: false,
            description: `Whether to add the first installment of the 13th salary, as asked for in ${advanceMonth}.`,
          },
          dependents: { type: "integer", minimum: 0, maximum: 99, default: 0, description: "Dependents for income tax." },
          start: { type: "string", format: "date", description: "The first day of vacation, YYYY-MM-DD, for the dates and the payment deadline." },
        },
        required: ["salary"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const salary = read.amount("salary", 3000);
        const variable = read.amount("variablePay", 500, 0);
        const absences = read.whole("absences", 0, 366, 0);
        const days = vacationDays(absences);
        const soldDays = read.whole("soldDays", 0, fullDays, 0);
        if (days === 0) read.fail(`More than ${mostAbsences} unjustified absences earn no vacation for the period.`, null);
        else if (soldDays > sellableDays(days)) read.fail(`soldDays can be at most ${sellableDays(days)}, a third of the ${days} vacation days.`, null);
        const advance = read.flag("advanceThirteenth");
        const dependents = read.whole("dependents", 0, 99, 0);
        const start = read.optionalDate("start");
        const problem = read.problem();
        if (problem) return problem;
        const result = vacationPay({ salary, variable, absences, soldDays, advance, dependents, start });
        return {
          days: result.days,
          restDays: result.restDays,
          soldDays: result.soldDays,
          vacation: result.vacation,
          bonus: result.bonus,
          abono: result.abono,
          abonoBonus: result.abonoBonus,
          thirteenthAdvance: result.advance,
          inss: result.inss,
          irrf: result.irrf,
          total: result.total,
          start: result.start,
          end: result.end,
          payBy: result.payBy,
        };
      },
    },
  ];
}
