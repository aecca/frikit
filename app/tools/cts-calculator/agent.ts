import type { AgentTool } from "~/lib/agent";
import { inputReader, localToday } from "~/lib/agent-input";
import type { Lang } from "~/lib/paths";
import { coverage, firstCoveredYear, payProperties, readHalf, readPay, yearProperty } from "~/lib/peru-pay-agent";
import { calculateCts, type Deposit, periodGratification, periodOf, timeWorked, upcomingPeriod } from "./logic";

const deposits: readonly Deposit[] = ["may", "november"];

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "calculate_peru_cts",
      description: `Works out a worker's CTS deposit in Peru (compensación por tiempo de servicios), like this page: what the employer pays into the worker's CTS account in May or November for the six months before. The computable pay is the monthly salary plus the family allowance, the average overtime and commissions, and a sixth of the gratificación paid in those months; the deposit is a twelfth of it for each full month worked and a 360th for each day of the first, incomplete month. Small businesses in REMYPE pay half, micro businesses pay nothing, and nothing is owed before a full month of work. It covers ${coverage}. Amounts are in soles (S/), rounded to cents. Returns deposit and year; periodStart and periodEnd, the six months counted (YYYY-MM-DD); payBy, the deadline, moved to Monday when it falls on a weekend; months and days counted; owed, false before a full month of work; gratification, the one used, and gratificationSixth; familyAllowanceAmount (0 without it); computablePay; forMonths; forDays; and total, the deposit.`,
      input: {
        type: "object",
        properties: {
          deposit: {
            type: "string",
            enum: deposits,
            description:
              "may for the deposit of May, which counts November 1 to April 30, or november for the one of November, which counts May 1 to October 31. Send it with year, or leave both out for the next deposit not yet due, like the page.",
          },
          year: yearProperty(`The year of the deposit, from ${firstCoveredYear} to next year. The May deposit of 2027 counts from November 1, 2026.`),
          ...payProperties,
          start: {
            type: "string",
            format: "date",
            description: "The worker's first day, YYYY-MM-DD. Leave it out if the worker was already there when the six months began.",
          },
          gratification: {
            type: "number",
            minimum: 0,
            description:
              "The gratificación paid in those six months, in soles: the December one for the May deposit, the July one for November. Leave it out to work it out from the other details, like the page does.",
          },
        },
        required: ["salary"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const pay = readPay(read);
        const start = read.optionalDate("start");
        const gratification = read.optionalAmount("gratification", 2113);
        const chosen = readHalf(read, input, "deposit", deposits);
        const problem = read.problem();
        if (problem) return problem;
        const period = chosen ? periodOf(chosen.half, chosen.year) : upcomingPeriod(localToday());
        const used = gratification ?? periodGratification(period, { ...pay, start });
        const worked = timeWorked(start, period);
        const result = calculateCts({ period, ...pay, gratification: used, months: worked.months, days: worked.days });
        return {
          deposit: period.deposit,
          year: period.year,
          periodStart: period.from,
          periodEnd: period.to,
          payBy: period.payBy,
          months: result.months,
          days: result.days,
          owed: result.owed,
          gratification: used,
          gratificationSixth: result.sixth,
          familyAllowanceAmount: result.allowance,
          computablePay: result.computable,
          forMonths: result.byMonths,
          forDays: result.byDays,
          total: result.total,
        };
      },
    },
  ];
}
