import type { AgentTool } from "~/lib/agent";
import { inputReader, localToday } from "~/lib/agent-input";
import { dependentDeduction, thirteenthRules } from "~/lib/brazil-labor";
import type { Lang } from "~/lib/paths";
import { startsAfter, thirteenth } from "./logic";

const monthDay = new Intl.DateTimeFormat("en", { month: "long", day: "numeric", timeZone: "UTC" });

export function monthDayText(value: string) {
  return monthDay.format(new Date(`2000-${value}T00:00:00Z`));
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "calculate_brazil_13th_salary",
      description: `Works out this year's 13th salary in Brazil (décimo terceiro) under the current rules, like this page: a twelfth of the monthly pay, the salary plus the average variable pay, per month of the year with ${thirteenthRules.minDaysInMonth} or more days worked. The first installment, due by ${monthDayText(thirteenthRules.advanceBy)}, is ${thirteenthRules.advanceShare} % of the monthly pay with no deductions; for someone hired this year, ${thirteenthRules.advanceShare} % of a twelfth per month with ${thirteenthRules.advanceMinDaysInMonth} or more days worked by then. The second, due by ${monthDayText(thirteenthRules.payBy)}, is the rest after INSS and IRRF, both on the whole 13th salary and apart from the month's pay: INSS by the current bands up to the ceiling; IRRF by the monthly table on the 13th salary less INSS and R$ ${dependentDeduction} per dependent, or less the simplified discount when that is larger, minus the current reduction for lower incomes. Amounts are in reais (R$), rounded to cents. Returns year; months, the twelfths earned; gross; firstInstallment (months, amount, payBy); secondInstallment (amount, payBy); inss; irrf; and net, the 13th salary after both.`,
      input: {
        type: "object",
        properties: {
          salary: { type: "number", minimum: 0, description: "Gross monthly salary in reais (R$), like 3000." },
          variablePay: {
            type: "number",
            minimum: 0,
            default: 0,
            description: "The monthly average of commissions, overtime and other variable pay this year, in reais.",
          },
          start: {
            type: "string",
            format: "date",
            description: "The worker's first day, YYYY-MM-DD, when hired this year. Leave it out for a whole year.",
          },
          dependents: { type: "integer", minimum: 0, maximum: 99, default: 0, description: "Dependents for income tax." },
        },
        required: ["salary"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const year = Number(localToday().slice(0, 4));
        const salary = read.amount("salary", 3000);
        const variable = read.amount("variablePay", 500, 0);
        const start = read.optionalDate("start");
        const dependents = read.whole("dependents", 0, 99, 0);
        if (startsAfter(year, start)) read.fail(`start is after ${year}: send a first day up to ${year}-12-31, or leave it out for a whole year.`, null);
        const problem = read.problem();
        if (problem) return problem;
        const result = thirteenth({ year, start, salary, variable, dependents });
        return {
          year: result.year,
          months: result.months,
          gross: result.gross,
          firstInstallment: result.first,
          secondInstallment: result.second,
          inss: result.inss,
          irrf: result.irrf,
          net: result.net,
        };
      },
    },
  ];
}
