import type { AgentTool } from "~/lib/agent";
import { inputReader, localToday, nextYear } from "~/lib/agent-input";
import { desahucioShare, dismissalRule, firstCoveredYear, iessRate, noNoticeDays, regions, reserveFund, ruleOf, vacationRule } from "~/lib/ecuador-labor";
import type { Lang } from "~/lib/paths";
import { modes } from "../ecuador-bonus-calculator/logic";
import { yearsOf } from "../settlement-calculator/agent";
import { reasons, settle } from "./logic";

const calendar = new Intl.DateTimeFormat("en", { day: "numeric", month: "long", timeZone: "UTC" });

function dayOf(monthDay: string) {
  return calendar.format(new Date(`2001-${monthDay}T00:00:00Z`));
}

const thirteenth = ruleOf("thirteenth", "sierra");
const sierra = ruleOf("fourteenth", "sierra");
const costa = ruleOf("fourteenth", "costa");

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "calculate_ecuador_settlement",
      description: `Works out a worker's final settlement in Ecuador (liquidación or acta de finiquito) under the Código del Trabajo, like this page: gross amounts before the ${iessRate} % IESS contribution on the unpaid salary. The monthly pay is the salary plus the average overtime and commissions. It adds the unpaid salary for the days worked in the last month (a full month counts as 30, on the salary alone); the 13th and 14th salaries, paid monthly by default, so only the last month's part is owed, or, if the worker gets them in one sum, the part of the current period (13th: a twelfth of the pay from ${dayOf(thirteenth.periodStart)}; 14th: the basic wage on the last day, from ${dayOf(sierra.periodStart)} in the Sierra and Amazonía or ${dayOf(costa.periodStart)} in the Costa and Galápagos), plus the one-sum payment of the period just ended when the last day falls before its deadline (${dayOf(thirteenth.payBy)}, ${dayOf(sierra.payBy)} or ${dayOf(costa.payBy)}) and it wasn't paid; prorated vacation for the current year of service, 1/${vacationRule.earningsShare} of the year's pay for the ${vacationRule.days} days plus a day's pay for each extra day by seniority (one per year beyond ${vacationRule.extraAfterYears}, up to ${vacationRule.maxExtraDays}); untaken vacation days at a day's pay; the reserve fund, ${reserveFund.percent} % of the last month's salary from the second year, plus any months left unpaid; the desahucio bonus, ${desahucioShare * 100} % of the monthly pay per year of service, part of a year prorated, on a resignation with notice, a mutual agreement, an unfair dismissal or the end of a work or service contract; and on an unfair dismissal (despido intempestivo) ${dismissalRule.minMonths} months of pay up to ${dismissalRule.minUpToYears} years of service, then a month per year, part of a year counting as whole, up to ${dismissalRule.maxMonths}. Leaving without notice deducts ${noNoticeDays} days of pay, never more than what is owed; a visto bueno or the end of a trial period pays neither bonus nor severance. It covers last days from ${firstCoveredYear}-01-01 to the end of next year. Amounts are in US dollars, rounded to cents. Returns start and end; service as years, months and days; monthlyPay; unpaidSalary (days, amount); thirteenth and fourteenth (amount, months and days counted, or null for both when paid monthly; the 14th adds basicWage); previousBonus, the one-sum payment of the period just ended (bonus, year, amount, paid), or null; vacation (daysPerYear, months, days, amount); unusedVacation (days, amount); reserveFund (days, amount); unpaidReserveFund (months, amount); desahucioBonus; severance (months, amount); noNoticeDeduction; and total.`,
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
            description:
              "Why the job ended: resignation (with written notice, desahucio), agreement (mutual agreement), dismissal (despido intempestivo, without a labor inspector's visto bueno), term (end of a contract for a specific work or service), cause (a visto bueno or the end of a trial period) or abandonment (leaving without notice or just cause).",
          },
          salary: { type: "number", minimum: 0, description: "Gross monthly salary in US dollars, like 800." },
          variablePay: {
            type: "number",
            minimum: 0,
            default: 0,
            description: "The monthly average of overtime, commissions and other regular pay on top of the salary, in US dollars.",
          },
          region: {
            type: "string",
            enum: regions,
            default: "sierra",
            description: "Where the worker works, for the 14th salary: sierra (Sierra and Amazonía) or costa (Costa and Galápagos).",
          },
          bonusPayment: {
            type: "string",
            enum: modes,
            default: "monthly",
            description: "How the worker gets the 13th and 14th: monthly (with each salary, the default by law) or accumulated (in one sum, on written request).",
          },
          unusedVacationDays: { type: "integer", minimum: 0, default: 0, description: "Vacation days from completed years of service not taken yet." },
          unpaidReserveFundMonths: {
            type: "integer",
            minimum: 0,
            default: 0,
            description: "Months after the first year whose reserve fund the employer neither paid nor deposited with the IESS.",
          },
          alreadyPaid: {
            type: "boolean",
            default: false,
            description: "true if the one-sum 13th or 14th of the period just ended was already paid. Only matters when previousBonus isn't null.",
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
        const salary = read.amount("salary", 800);
        const variable = read.amount("variablePay", 100, 0);
        const region = read.choice("region", regions, "sierra");
        const mode = read.choice("bonusPayment", modes, "monthly");
        const unusedDays = read.days("unusedVacationDays");
        const unpaidFundMonths = read.whole("unpaidReserveFundMonths", 0, 600, 0);
        const paid = read.flag("alreadyPaid");
        const endYear = Number(end.slice(0, 4));
        const last = nextYear();
        if (endYear < firstCoveredYear || endYear > last) read.fail(`Send end from ${firstCoveredYear}-01-01 to ${last}-12-31, the years this tool covers.`, null);
        if (end < start) read.fail("end comes before start: send the first day as start and the last day as end.", null);
        const problem = read.problem();
        if (problem) return problem;
        const result = settle({ start, end, salary, variable, reason, region, mode, unusedDays, unpaidFundMonths, paid });
        const counted = (time: { months: number; days: number } | null) => ({ months: time?.months ?? null, days: time?.days ?? null });
        return {
          start,
          end,
          service: yearsOf(result.service),
          monthlyPay: result.pay,
          unpaidSalary: result.salary,
          thirteenth: { amount: result.thirteenth.amount, ...counted(result.thirteenth.time) },
          fourteenth: { amount: result.fourteenth.amount, ...counted(result.fourteenth.time), basicWage: result.fourteenth.wage },
          previousBonus: result.pendingBonus ? { ...result.pendingBonus, paid } : null,
          vacation: { daysPerYear: result.vacations.days, months: result.vacations.time.months, days: result.vacations.time.days, amount: result.vacations.amount },
          unusedVacation: result.unused,
          reserveFund: result.reserveFund,
          unpaidReserveFund: result.unpaidReserveFund,
          desahucioBonus: result.desahucio,
          severance: result.severance,
          noNoticeDeduction: result.noNotice,
          total: result.total,
        };
      },
    },
  ];
}
