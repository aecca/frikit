import type { AgentTool } from "~/lib/agent";
import { inputReader, localToday, nextYear } from "~/lib/agent-input";
import { bonuses, firstCoveredYear, regions, ruleOf, upcomingYear } from "~/lib/ecuador-labor";
import type { Lang } from "~/lib/paths";
import { calculateBonus, modes } from "./logic";

const firstYear = firstCoveredYear + 1;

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
      name: "calculate_ecuador_decimos",
      description: `Works out Ecuador's 13th or 14th salary (décima tercera or décima cuarta remuneración) under the Código del Trabajo, like this page. The 13th is a twelfth of everything earned in the year from ${dayOf(thirteenth.periodStart)} (the salary plus overtime, commissions and other regular pay, without the 13th, 14th or reserve fund), paid by ${dayOf(thirteenth.payBy)}. The 14th is one basic wage (salario básico unificado) a year for every worker: in the Sierra and Amazonía for the year from ${dayOf(sierra.periodStart)}, paid by ${dayOf(sierra.payBy)}; in the Costa and Galápagos for the year from ${dayOf(costa.periodStart)}, paid by ${dayOf(costa.payBy)}. Both are paid monthly by default, a twelfth with each salary, or in one sum if the worker asked for it in writing. The one-sum 14th uses the basic wage in force on the payment day, or on the last day for someone who leaves; the monthly 14th is a twelfth of each month's basic wage. Someone who starts or leaves during the period gets the part for the time worked: whole calendar months plus loose days on a 360-day year. Neither pays IESS contributions or income tax. It covers payments from ${firstYear} to next year only: future basic wages aren't known. Amounts are in US dollars, rounded to cents. Returns bonus; region (null for the 13th); year, the year it is paid; periodStart, periodEnd and payBy; from and to, the part of the period worked; worked, false if none; months and days counted; leaves, true when the worker leaves before the period ends; basicWage and basicWageDate for the one-sum 14th (null otherwise); mode; amount, the one-sum value; installments, the monthly payments grouped by basic wage (from, to, perMonth, months, days, amount); and total, the amount for the mode asked.`,
      input: {
        type: "object",
        properties: {
          bonus: { type: "string", enum: bonuses, description: "thirteenth (décimo tercero) or fourteenth (décimo cuarto)." },
          region: {
            type: "string",
            enum: regions,
            default: "sierra",
            description: "Only for the 14th: sierra (Sierra and Amazonía) or costa (Costa and Galápagos), where the worker works.",
          },
          year: {
            type: "integer",
            minimum: firstYear,
            maximum: nextYear(),
            description: "The year it is paid, like 2026 for the 13th paid in December 2026. Leave it out for the next payment, like the page.",
          },
          mode: {
            type: "string",
            enum: modes,
            default: "accumulated",
            description: "accumulated (one sum by the deadline, on the worker's written request) or monthly (a twelfth with each salary, the default by law).",
          },
          start: { type: "string", format: "date", description: "Only if the worker started during the period: the first day, YYYY-MM-DD." },
          end: { type: "string", format: "date", description: "Only if the worker leaves during the period: the last day, YYYY-MM-DD." },
          monthlyPay: {
            type: "number",
            minimum: 0,
            description: "Needed for the 13th: what the worker earns a month in US dollars, salary plus overtime and commissions, or its average, like 800.",
          },
        },
        required: ["bonus"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const bonus = read.choice("bonus", bonuses);
        const region = read.choice("region", regions, "sierra");
        const year = read.whole("year", firstYear, nextYear(), upcomingYear(bonus, region, localToday()));
        const mode = read.choice("mode", modes, "accumulated");
        const start = read.optionalDate("start");
        const end = read.optionalDate("end");
        const pay = bonus === "thirteenth" ? read.amount("monthlyPay", 800) : 0;
        if (start !== null && end !== null && end < start) read.fail("end comes before start: send the first day as start and the last day as end.", null);
        const problem = read.problem();
        if (problem) return problem;
        const result = calculateBonus({ bonus, region, year, mode, start, end, pay });
        const accumulatedWage = mode === "accumulated" && result.wage !== null;
        return {
          bonus,
          region: bonus === "fourteenth" ? region : null,
          year,
          periodStart: result.period.from,
          periodEnd: result.period.to,
          payBy: result.period.payBy,
          from: result.from,
          to: result.to,
          worked: result.worked,
          months: result.time.months,
          days: result.time.days,
          leaves: result.leaves,
          basicWage: accumulatedWage ? result.wage : null,
          basicWageDate: accumulatedWage ? result.paidOn : null,
          mode,
          amount: result.accumulated,
          installments: result.parts.map((part) => ({
            from: part.from,
            to: part.to,
            perMonth: part.perMonth,
            months: part.time.months,
            days: part.time.days,
            amount: part.amount,
          })),
          total: result.total,
        };
      },
    },
  ];
}
