import type { AgentTool } from "~/lib/agent";
import { inputReader, localToday, nextYear } from "~/lib/agent-input";
import type { Lang } from "~/lib/paths";
import { familyAllowanceOn, healthBonus } from "~/lib/peru-labor";
import { coverage, firstCoveredYear, healthProperty, healths, payProperties, readPay } from "~/lib/peru-pay-agent";
import { reasons, type Span, settle } from "./logic";

export function yearsOf(span: Span) {
  return { years: Math.floor(span.months / 12), months: span.months % 12, days: span.days };
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "calculate_peru_settlement",
      description: `Works out a worker's final settlement in Peru (liquidación de beneficios sociales), like this page: what the employer owes when the job ends, due within 48 hours of the last day. It adds the prorated CTS since the current deposit period began, with a sixth of that period's gratificación once it was paid; a full CTS deposit or July gratificación whose deadline hadn't passed by the last day and that wasn't paid yet; the prorated gratificación of the half-year, by full calendar months, plus the extraordinary bonus (9 % with EsSalud, 6.75 % with a private EPS); the prorated vacation of the current year of service; a day's pay for each unused vacation day, and as much again for the expired ones; and severance for an unfair dismissal. Severance is 1.5 monthly pays per year of service, up to 12, in the general regime, or 1.5 per month left on a fixed-term contract, up to 12; 20 days' pay per year, up to 120, in a small business; 10 per year, up to 90, in a micro business; none in the first 3 months. Small businesses in REMYPE pay half the CTS, gratificación and vacation; micro businesses pay no CTS or gratificación and half the vacation. Before a full month of service only unused vacation days are owed. The monthly pay used is the salary plus the family allowance and the average overtime and commissions. It covers last days ${coverage}. Amounts are in soles (S/), rounded to cents. Returns start and end; service as years, months and days; eligible, false before a full month of service; probation, true in the first 3 months; familyAllowanceAmount (0 without it); computablePay; cts (amount, months and days counted, gratificationSixth); previousCts, the unpaid full deposit (deposit, year, payBy, amount) or null; gratification (amount, months, bonus), 0 once that half-year's gratificación was paid; julyGratification (amount, bonus) or null; vacation (amount, months, days); unusedVacation and expiredVacation (days, amount); severance; bonusRate in percent; pendingPayment, the payment alreadyPaid refers to (july, december, may or november) or null; and total.`,
      input: {
        type: "object",
        properties: {
          start: { type: "string", format: "date", description: "The worker's first day, YYYY-MM-DD." },
          end: {
            type: "string",
            format: "date",
            description: `The last day worked, YYYY-MM-DD, from ${firstCoveredYear}-01-01 to the end of next year. Leave it out for today, like the page.`,
          },
          reason: {
            type: "string",
            enum: reasons,
            default: "resignation",
            description: "Why the job ended: resignation (a resignation or the end of the contract) or dismissal (an unfair dismissal, without just cause or without proving it).",
          },
          contractEnd: {
            type: "string",
            format: "date",
            description:
              "Only for a fixed-term contract in the general regime: the date it was due to end, YYYY-MM-DD. An unfair dismissal then pays for the months left. Leave it out for a permanent contract.",
          },
          ...payProperties,
          health: healthProperty,
          unusedVacationDays: {
            type: "integer",
            minimum: 0,
            default: 0,
            description: "Vacation days earned in completed years of service and not taken. Each pays a day of the monthly pay (a 30th).",
          },
          expiredVacationDays: {
            type: "integer",
            minimum: 0,
            default: 0,
            description:
              "How many of the unused days expired: days not taken in the year after the one they were earned. Each adds the same pay again as compensation. At most unusedVacationDays.",
          },
          alreadyPaid: {
            type: "boolean",
            default: false,
            description:
              "Only matters when the last day falls between the 1st and the deadline of a payment: the July gratificación (July 1 to 15), the December one (December 1 to 15) or a CTS deposit (May 1 to 15 or November 1 to 15, later when the 15th is a weekend). true if that payment was already received; pendingPayment in the result says which one it is.",
          },
        },
        required: ["start", "salary"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const start = read.date("start");
        const end = read.date("end", localToday());
        const reason = read.choice("reason", reasons, "resignation");
        const contractEnd = read.optionalDate("contractEnd");
        const pay = readPay(read);
        const health = read.choice("health", healths, "essalud");
        const pendingDays = read.days("unusedVacationDays");
        const expiredDays = read.days("expiredVacationDays");
        const paid = read.flag("alreadyPaid");
        const last = nextYear();
        const endYear = Number(end.slice(0, 4));
        if (endYear < firstCoveredYear || endYear > last) read.fail(`Send end from ${firstCoveredYear}-01-01 to ${last}-12-31, the years this tool covers.`, null);
        if (end < start) read.fail("end comes before start: send the first day as start and the last day as end.", null);
        if (expiredDays > pendingDays) read.fail("expiredVacationDays can't be more than unusedVacationDays: expired days are part of the unused ones.", null);
        const problem = read.problem();
        if (problem) return problem;
        const result = settle({ start, end, ...pay, health, reason, contractEnd, pendingDays, expiredDays, paid });
        return {
          start,
          end,
          service: yearsOf(result.service),
          eligible: result.eligible,
          probation: result.probation,
          familyAllowanceAmount: pay.family ? familyAllowanceOn(end) : 0,
          computablePay: result.computable,
          cts: { amount: result.cts.amount, months: result.cts.time.months, days: result.cts.time.days, gratificationSixth: result.cts.sixth },
          previousCts: result.previousCts && {
            deposit: result.previousCts.period.deposit,
            year: result.previousCts.period.year,
            payBy: result.previousCts.period.payBy,
            amount: result.previousCts.amount,
          },
          gratification: result.gratification,
          julyGratification: result.july,
          vacation: { amount: result.vacations.amount, months: result.vacations.time.months, days: result.vacations.time.days },
          unusedVacation: result.pending,
          expiredVacation: result.expired,
          severance: result.severance,
          bonusRate: healthBonus[health] * 100,
          pendingPayment: result.pendingKind,
          total: result.total,
        };
      },
    },
  ];
}
