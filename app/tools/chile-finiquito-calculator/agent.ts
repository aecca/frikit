import type { AgentTool } from "~/lib/agent";
import { inputReader, localToday } from "~/lib/agent-input";
import type { Lang } from "~/lib/paths";
import { causes, noticeDays, settle, severance, surcharges, ufOn, vacation } from "./logic";

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "calculate_chile_finiquito",
      description: `Works out a finiquito in Chile, like this page: what the employer owes when a job ends under the Código del Trabajo. Time is counted in months and days from the first day to the last, as the Dirección del Trabajo does. On a dismissal for the company's needs or by desahucio (article 161) it adds the pay in lieu of notice (one last monthly pay, unless the worker got ${noticeDays} days of written notice) and, after ${severance.minYears} year or more, ${severance.daysPerYear} days of the last monthly pay per year of service and fraction over ${severance.fractionMonths} months, up to ${severance.maxDays} days (no limit for workers hired before ${severance.noMaxHiredBefore}). The monthly pay for both is the salary plus the other monthly payments, capped at ${severance.capUf} UF of the last day of the month before the payment. When a court finds the dismissal unjustified, both are owed and the years-of-service pay grows by ${surcharges.companyNeeds}% under article 161, ${surcharges.contractEnd}% under article 159, ${surcharges.misconduct}% under article 160, or ${surcharges.implausible}% under article 160 numbers 1, 5 or 6 with no plausible motive. On any exit it adds the unpaid days at the monthly pay divided by 30 and the feriado: the untaken working days plus ${vacation.days} working days a year (${vacation.southernDays} in Magallanes, Aysén and Palena, plus progressive days after ${vacation.progressiveAfterYears} years) for the months and days since the last anniversary, counted from the day after the end with the Saturdays, Sundays and holidays in between, at the salary divided by 30. Amounts are in Chilean pesos (CLP), rounded to whole pesos; the legal severance payments are not taxable income. Returns start and end; service (years, months, days); uf; cap; indemnityBase; capped; yearsOfServicePay (years, amount); surcharge (rate in percent, amount); noticePay; vacation (yearlyDays, proportionalDays, pendingDays, calendarDays, amount; days have decimals); unpaidWages (days, amount); and total.`,
      input: {
        type: "object",
        properties: {
          start: { type: "string", format: "date", description: "The worker's first day, YYYY-MM-DD." },
          end: { type: "string", format: "date", description: "The last day of the contract, YYYY-MM-DD. Leave it out for today, like the page." },
          cause: {
            type: "string",
            enum: causes,
            default: "needs",
            description:
              "Why the job ends: needs (the company's needs or desahucio, article 161), term (end of the agreed term or the work, or force majeure, article 159 numbers 4 to 6), misconduct (dismissal for a serious fault of article 160) or resignation (resignation or mutual agreement).",
          },
          courtFoundUnjustified: {
            type: "boolean",
            default: false,
            description: "true if a court found the dismissal unjustified, improper or wrong (article 168). Not for a resignation.",
          },
          noPlausibleMotive: {
            type: "boolean",
            default: false,
            description: "Only for misconduct found unjustified: true if the court also found no plausible motive for a dismissal under article 160 numbers 1, 5 or 6.",
          },
          noticeGiven: {
            type: "boolean",
            default: false,
            description: `Only for needs: true if the employer gave ${noticeDays} days of written notice, so no pay in lieu of notice is owed.`,
          },
          salary: { type: "number", minimum: 0, description: "Monthly base salary (sueldo) in Chilean pesos (CLP), like 1000000. Vacation is paid on it." },
          otherMonthlyPay: {
            type: "number",
            minimum: 0,
            default: 0,
            description: "Other regular monthly payments, like the monthly gratificación, meal and transport allowances, without overtime or the family allowance. They count for the severance payments.",
          },
          unpaidDays: { type: "integer", minimum: 0, default: 0, description: "Days worked and not paid yet." },
          pendingVacationDays: {
            type: "number",
            minimum: 0,
            default: 0,
            description: "Untaken working days of feriado from completed years of service.",
          },
          southernZone: { type: "boolean", default: false, description: "true if the job is in Magallanes, Aysén or the province of Palena." },
          uf: {
            type: "number",
            minimum: 0,
            description: "Pesos per UF on the last day of the month before the payment, like 41439.89. Leave it out for the value of a payment made today.",
          },
        },
        required: ["start", "salary"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const start = read.date("start");
        const end = read.date("end", localToday());
        const cause = read.choice("cause", causes, "needs");
        const unjustified = read.flag("courtFoundUnjustified");
        const implausible = read.flag("noPlausibleMotive");
        const noticeGiven = read.flag("noticeGiven");
        const salary = read.amount("salary", 1000000);
        const extras = read.amount("otherMonthlyPay", 100000, 0);
        const unpaidDays = read.days("unpaidDays");
        const vacationDays = read.amount("pendingVacationDays", 15, 0);
        const southern = read.flag("southernZone");
        const uf = read.optionalAmount("uf", 41439.89) || ufOn(localToday());
        if (end < start) read.fail("end comes before start: send the first day as start and the last day as end.", null);
        if (cause === "resignation" && unjustified) read.fail("courtFoundUnjustified is only for a dismissal: leave it out for a resignation.", null);
        if (implausible && !(cause === "misconduct" && unjustified)) read.fail("noPlausibleMotive is only for misconduct with courtFoundUnjustified set to true.", null);
        const problem = read.problem();
        if (problem) return problem;
        const result = settle({ start, end, salary, extras, cause, unjustified, implausible, noticeGiven: cause === "needs" && noticeGiven, unpaidDays, vacationDays, southern, uf });
        return {
          start,
          end,
          service: result.service,
          uf,
          cap: result.cap,
          indemnityBase: result.base,
          capped: result.capped,
          yearsOfServicePay: { years: result.severance.years, amount: result.severance.amount },
          surcharge: result.surcharge,
          noticePay: result.notice,
          vacation: {
            yearlyDays: result.vacation.yearly,
            proportionalDays: result.vacation.proportional,
            pendingDays: result.vacation.pending,
            calendarDays: result.vacation.calendar,
            amount: result.vacation.amount,
          },
          unpaidWages: result.unpaid,
          total: result.total,
        };
      },
    },
  ];
}
