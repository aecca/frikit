import type { AgentTool } from "~/lib/agent";
import { inputReader, localToday, nextYear } from "~/lib/agent-input";
import type { Lang } from "~/lib/paths";
import { contracts, dismissal, earlierDismissal, firstDay, interestRate, settle, transportRule, vacationDaysPerYear } from "./logic";

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "calculate_colombia_settlement",
      description: `Works out a final settlement (liquidación) in Colombia, like this page: what the employer owes when a job ends under the Código Sustantivo del Trabajo. Time is counted in months of 30 days and years of 360. When the salary is up to ${transportRule.upToMinimumWages} monthly minimum wages, the transport allowance is added to it for severance pay and the service premium. It adds severance pay (cesantías: a month of that salary per year, for the days worked in the calendar year of the last day) and its interest (${interestRate}% a year, for the same days); the service premium for the days of the current semester, unless it was already paid; untaken vacation (${vacationDaysPerYear} days of salary per 360 days worked, minus the days already taken); unpaid days of salary and transport allowance; and, on a dismissal without just cause, the pay of article 64: on an open-ended contract ${dismissal.days[0]} days for the first year and ${dismissal.days[1]} for each later year and fraction (${dismissal.highDays[0]} and ${dismissal.highDays[1]} from a salary of ${dismissal.highFromMinimumWages} minimum wages, and the older table of Ley 50 de 1990 for workers who had ${earlierDismissal.servedYears} years of service on ${earlierDismissal.on}), on a fixed-term contract the salary for the days left until its agreed end. Minimum wage and transport allowance are the ones in force on the last day, or the latest known. Exits from ${firstDay} to the end of next year. Amounts are gross, in Colombian pesos (COP), rounded to whole pesos. Returns start and end; serviceDays; minimumWage; transportAllowance (0 when it doesn't apply); benefitsBase; severancePay (days, amount); severanceInterest; servicePremium (days, amount, paid: true when it was already paid); vacation (days, with decimals, and amount); unpaidWages (days, amount, transportAllowance); dismissalPay (days, with decimals, and amount); and total.`,
      input: {
        type: "object",
        properties: {
          start: { type: "string", format: "date", description: "The worker's first day, YYYY-MM-DD." },
          end: {
            type: "string",
            format: "date",
            description: `The last day worked, YYYY-MM-DD, from ${firstDay} to the end of next year. Leave it out for today, like the page.`,
          },
          salary: {
            type: "number",
            minimum: 0,
            description: "Monthly salary in Colombian pesos (COP), without the transport allowance, like 3000000. If it changes from month to month, the average of the last year.",
          },
          dismissed: {
            type: "boolean",
            default: false,
            description: "true for a dismissal without just cause, or when the worker quits over the employer's serious fault. Leave it out for a resignation or any other end.",
          },
          contract: {
            type: "string",
            enum: contracts,
            default: "indefinite",
            description: "Only for a dismissal: indefinite (open-ended) or fixed (fixed-term).",
          },
          agreedEnd: {
            type: "string",
            format: "date",
            description: "Only for a dismissal from a fixed-term contract: the day it was due to end, YYYY-MM-DD.",
          },
          unpaidDays: { type: "integer", minimum: 0, default: 0, description: "Days worked and not paid yet." },
          vacationDaysTaken: {
            type: "number",
            minimum: 0,
            default: 0,
            description: "Vacation days already taken since the start, to take off the vacation earned.",
          },
          premiumPaid: {
            type: "boolean",
            default: false,
            description: "Only for a last day in June, or from 1 to 20 December: true if the service premium of that semester was already paid, so it isn't added again. After 20 December it counts as paid.",
          },
        },
        required: ["start", "salary"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const start = read.date("start");
        const end = read.date("end", localToday());
        const salary = read.amount("salary", 3000000);
        const dismissed = read.flag("dismissed");
        const contract = read.choice("contract", contracts, "indefinite");
        const agreedEnd = read.optionalDate("agreedEnd");
        const unpaidDays = read.days("unpaidDays");
        const vacationTaken = read.amount("vacationDaysTaken", 15, 0);
        const premiumPaid = read.flag("premiumPaid");
        const lastDay = `${nextYear()}-12-31`;
        if (end < firstDay || end > lastDay) read.fail(`Send end from ${firstDay} to ${lastDay}, the exits this tool covers.`, null);
        if (end < start) read.fail("end comes before start: send the first day as start and the last day as end.", null);
        if (dismissed && contract === "fixed" && agreedEnd === null) read.fail("Send agreedEnd, the day the fixed-term contract was due to end, YYYY-MM-DD.", null);
        if (agreedEnd !== null && agreedEnd < end) read.fail("agreedEnd comes before end: send the day the contract was due to end, on or after the last day.", null);
        const problem = read.problem();
        if (problem) return problem;
        const result = settle({ start, end, salary, dismissed, contract, agreedEnd, unpaidDays, vacationTaken, premiumPaid });
        return {
          start,
          end,
          serviceDays: result.service,
          minimumWage: result.minimumWage,
          transportAllowance: result.allowance,
          benefitsBase: result.base,
          severancePay: result.severance,
          severanceInterest: result.interest,
          servicePremium: { days: result.premium.days, amount: result.premium.amount, paid: result.premium.paid },
          vacation: result.vacations,
          unpaidWages: { days: result.unpaid.days, amount: result.unpaid.amount, transportAllowance: result.unpaid.allowance },
          dismissalPay: result.dismissal,
          total: result.total,
        };
      },
    },
  ];
}
