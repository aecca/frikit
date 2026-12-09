import type { AgentTool } from "~/lib/agent";
import { inputReader, localToday } from "~/lib/agent-input";
import type { Lang } from "~/lib/paths";
import { healthBonus } from "~/lib/peru-labor";
import { coverage, firstCoveredYear, healthProperty, healths, payProperties, readHalf, readPay, yearProperty } from "~/lib/peru-pay-agent";
import { calculateGratification, fullMonths, type Half, semesterOf, upcomingSemester } from "./logic";

const payments: readonly Half[] = ["july", "december"];

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "calculate_peru_gratification",
      description: `Works out Peru's July or December gratificación, like this page. The computable pay is the monthly salary plus the family allowance and the average overtime and commissions; the gratificación is a sixth of it for each full calendar month worked in the half-year (January to June for July, July to December for December). On top, the employer pays an extraordinary bonus instead of the health contribution: 9 % with EsSalud, 6.75 % with a private EPS. Small businesses in REMYPE pay half and micro businesses pay nothing. No AFP or ONP is taken out, but it counts for income tax. It covers ${coverage}. Amounts are in soles (S/), rounded to cents. Returns payment and year; semesterStart and semesterEnd (YYYY-MM-DD); payBy, the legal deadline; months, the full months counted (0 to 6: a month started on a day other than the 1st doesn't count); familyAllowanceAmount (0 without it); computablePay; gratification; bonusRate in percent; bonus; and total, what the worker gets.`,
      input: {
        type: "object",
        properties: {
          payment: {
            type: "string",
            enum: payments,
            description: "july for the gratificación of July, december for the one of December. Send it with year, or leave both out for the next one not yet due, like the page.",
          },
          year: yearProperty(`The year of the payment, from ${firstCoveredYear} to next year.`),
          ...payProperties,
          start: {
            type: "string",
            format: "date",
            description: "The worker's first day, YYYY-MM-DD. Leave it out if the worker was already there when the half-year began.",
          },
          health: healthProperty,
        },
        required: ["salary"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const pay = readPay(read);
        const start = read.optionalDate("start");
        const health = read.choice("health", healths, "essalud");
        const chosen = readHalf(read, input, "payment", payments);
        const problem = read.problem();
        if (problem) return problem;
        const semester = chosen ? semesterOf(chosen.half, chosen.year) : upcomingSemester(localToday());
        const result = calculateGratification({ semester, ...pay, months: fullMonths(start, semester), health });
        return {
          payment: semester.half,
          year: semester.year,
          semesterStart: semester.from,
          semesterEnd: semester.to,
          payBy: semester.payBy,
          months: result.months,
          familyAllowanceAmount: result.allowance,
          computablePay: result.computable,
          gratification: result.gratification,
          bonusRate: healthBonus[health] * 100,
          bonus: result.bonus,
          total: result.total,
        };
      },
    },
  ];
}
