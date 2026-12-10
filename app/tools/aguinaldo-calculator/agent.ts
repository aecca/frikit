import type { AgentTool } from "~/lib/agent";
import { type InputReader, inputReader, localToday, nextYear } from "~/lib/agent-input";
import type { Lang } from "~/lib/paths";
import {
  argentinaAguinaldo,
  argentinaShare,
  type Country,
  countries,
  dailyDivisor,
  defaultPerWeek,
  exemptDays,
  halves,
  legalDays,
  mexicoAguinaldo,
  type Pay,
  type PayKind,
  type Period,
  payKinds,
  periodOf,
  upcomingPeriod,
  uruguayAguinaldo,
  uruguayDivisor,
  uruguayFirstYear,
  weekLength,
  weeksPerMonth,
} from "./logic";

const englishDay = new Intl.DateTimeFormat("en", { day: "numeric", month: "long", timeZone: "UTC" });

const salaryExamples: Record<Country, number> = { AR: 1500000, MX: 15000, UY: 50000 };

const wageExample = 2000;

const workedDaysExample = 130;

function firstYear(country: Country | null) {
  const first = nextYear() - 2;
  return country === "UY" ? Math.max(first, uruguayFirstYear) : first;
}

function englishDate(date: string) {
  return englishDay.format(new Date(`${date}T00:00:00Z`));
}

function halfYears(country: Country, year: number) {
  return halves
    .map((half) => periodOf(country, half, year))
    .map((period) => `${englishDate(period.from)} to ${englishDate(period.to)}, paid by ${englishDate(period.payBy)}`)
    .join("; ");
}

function readYear(read: InputReader, country: Country) {
  return read.whole("year", firstYear(country), nextYear());
}

function readPeriod(read: InputReader, input: Record<string, unknown>, country: Country): Period | null {
  if (country === "MX") {
    if (input.payment !== undefined && input.payment !== "december") {
      read.fail("Mexico pays the aguinaldo once a year, in December: send only year, or leave it out for the next one.", null);
    }
    return input.year === undefined ? null : periodOf(country, "december", readYear(read, country));
  }
  if (input.payment === undefined && input.year === undefined) return null;
  if (input.payment === undefined || input.year === undefined) {
    read.fail("Send payment and year together, like december and 2026, or leave both out for the next payment.", null);
  }
  return periodOf(country, read.choice("payment", halves), readYear(read, country));
}

function uruguayPay(read: InputReader, payKind: PayKind): Pay {
  if (payKind === "monthly") return { kind: "monthly", salary: read.amount("salary", salaryExamples.UY), variable: 0 };
  const wage = read.amount("dailyWage", wageExample);
  return { kind: "daily", wage, variable: 0, daysPerWeek: read.whole("daysPerWeek", 1, weekLength, defaultPerWeek) };
}

export function agentTools(_lang: Lang): AgentTool[] {
  const first = firstYear(null);
  const uruguayFirst = firstYear("UY");
  const years = uruguayFirst > first ? `Payments from ${first} to ${nextYear()}, in Uruguay from ${uruguayFirst}.` : `Payments from ${first} to ${nextYear()}.`;
  const mexicoPayBy = englishDate(periodOf("MX", "december", first).payBy);
  return [
    {
      name: "calculate_aguinaldo",
      description: `Works out the aguinaldo in Argentina, Mexico or Uruguay, like this page. In Argentina (AR) it is the sueldo anual complementario (SAC), paid twice a year: ${argentinaShare} % of the best gross monthly salary of each half-year (${halfYears("AR", first)}), in proportion to the days worked in the half-year when the job started or ended inside it. It's gross: the same contributions as the salary come out of it. In Mexico (MX) it is paid once a year, by ${mexicoPayBy}: at least ${legalDays} days of salary, the daily wage being the monthly salary divided by ${dailyDivisor}, in proportion to the days worked in the calendar year when the job started that year. Up to ${exemptDays} days of UMA are free of income tax (ISR), with the UMA in force on the last day to pay it or the latest one known; the rest is taxed. A worker paid the general minimum wage or less pays no ISR on the legal ${legalDays} days at all (LISR art. 93 I): minimumWage is general then, border when the daily wage is at most the northern border zone's minimum (the same applies if the job is in that zone), and null otherwise. In Uruguay (UY) it is paid twice a year: 1/${uruguayDivisor} of the pay earned in each half-year (${halfYears("UY", uruguayFirst)}), counting whole months and the other days as thirtieths of a month when the job started or ended inside it. A monthly worker earns the nominal monthly salary each month; a day worker (jornalero) earns the day wage for each day worked, estimated from daysPerWeek at ${weeksPerMonth} weeks a month when workedDays is left out. It's nominal: the worker's contributions and IRPF come out of it. A yearly decree sets Uruguay's pay days; a year without one yet takes the latest. When the job ends before the pay day, the aguinaldo is paid with the final settlement instead, and in Uruguay a dismissal for notoria mala conducta loses it. ${years} Amounts are in the country's currency (ARS, MXN or UYU), rounded to cents. Returns country; payment (june or december, always december in Mexico) and year; periodStart and periodEnd (YYYY-MM-DD); payBy, the last day to pay it; amount, the gross aguinaldo; and argentina (bestSalary, share in percent, days counted and periodDays), mexico (dailyWage, aguinaldoDays, days worked in the year and yearDays, uma, the daily UMA used, umaFrom, the day it took effect, exemptLimit, minimumWage, exempt and taxable) or uruguay (payKind; worked, the months and days counted in the half-year; workedDays, a day worker's days worked or null; workedDaysEstimated; earned, the pay earned in the half-year; divisor).`,
      input: {
        type: "object",
        properties: {
          country: { type: "string", enum: countries, description: "AR for Argentina, MX for Mexico, UY for Uruguay." },
          payment: {
            type: "string",
            enum: halves,
            description:
              "Argentina and Uruguay: june for the aguinaldo paid in June, december for the one paid in December. Send it with year, or leave both out for the next one not yet due, like the page.",
          },
          year: {
            type: "integer",
            minimum: first,
            maximum: nextYear(),
            description: `The year of the payment. ${years} In Mexico send only year, or leave it out for the next one not yet due.`,
          },
          salary: {
            type: "number",
            minimum: 0,
            description: `Gross monthly salary. Argentina: the best one of the half-year, counting everything paid as salary, in pesos (ARS), like ${salaryExamples.AR}. Mexico: the monthly salary in pesos (MXN), like ${salaryExamples.MX}. Uruguay: the nominal monthly salary in pesos (UYU), like ${salaryExamples.UY}, with overtime and commissions, the average of the half-year if it changed; not for a day worker.`,
          },
          payKind: {
            type: "string",
            enum: payKinds,
            default: "monthly",
            description: "Uruguay only: monthly for a monthly salary, daily for a day worker (jornalero).",
          },
          dailyWage: { type: "number", minimum: 0, description: `Uruguayan day workers only: the nominal day wage (jornal) in pesos (UYU), like ${wageExample}.` },
          daysPerWeek: {
            type: "integer",
            minimum: 1,
            maximum: weekLength,
            default: defaultPerWeek,
            description: "Uruguayan day workers only: the days worked a week, to estimate the days worked in the half-year when workedDays is left out.",
          },
          workedDays: {
            type: "number",
            minimum: 0,
            description: "Uruguayan day workers only: the days worked (jornales) in the half-year. Leave it out to estimate them from daysPerWeek, like the page.",
          },
          aguinaldoDays: {
            type: "number",
            minimum: legalDays,
            default: legalDays,
            description: `Mexico only: days of salary paid as aguinaldo. The law gives at least ${legalDays}.`,
          },
          start: {
            type: "string",
            format: "date",
            description: "The worker's first day, YYYY-MM-DD. Leave it out if the worker was already there when the period began.",
          },
          end: {
            type: "string",
            format: "date",
            description: "Argentina and Uruguay only: the worker's last day, YYYY-MM-DD, if the job ends inside the half-year. Leave it out if the job goes on.",
          },
        },
        required: ["country"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const country = read.choice("country", countries);
        const mexico = country === "MX";
        const pay = country === "UY" ? uruguayPay(read, read.choice("payKind", payKinds, "monthly")) : null;
        const salary = pay === null ? read.amount("salary", salaryExamples[country]) : 0;
        const workedDays = pay?.kind === "daily" ? read.optionalAmount("workedDays", workedDaysExample) : null;
        const days = mexico ? read.amount("aguinaldoDays", legalDays, legalDays) : legalDays;
        const start = read.optionalDate("start");
        const end = read.optionalDate("end");
        const chosen = readPeriod(read, input, country);
        if (days < legalDays) read.fail(`Send aguinaldoDays of at least ${legalDays}, the legal minimum, or leave it out.`, null);
        if (mexico && end !== null) {
          read.fail(
            "Send end only for Argentina or Uruguay: in Mexico this works out the aguinaldo of a job that goes on; for one that ended, it is part of the finiquito.",
            null,
          );
        }
        if (start !== null && end !== null && end < start) read.fail("end comes before start: send the first day as start and the last day as end.", null);
        const problem = read.problem();
        if (problem) return problem;
        const period = chosen ?? upcomingPeriod(country, localToday());
        const base = { country, payment: period.half, year: period.year, periodStart: period.from, periodEnd: period.to, payBy: period.payBy };
        if (pay !== null) {
          const result = uruguayAguinaldo({ period, pay, start, end, days: workedDays });
          return {
            ...base,
            amount: result.amount,
            uruguay: {
              payKind: result.payKind,
              worked: result.worked,
              workedDays: result.jornales,
              workedDaysEstimated: result.estimated,
              earned: result.earned,
              divisor: result.divisor,
            },
          };
        }
        if (!mexico) {
          const result = argentinaAguinaldo({ period, bestSalary: salary, start, end });
          return {
            ...base,
            amount: result.amount,
            argentina: { bestSalary: result.bestSalary, share: result.share, days: result.days, periodDays: result.periodDays },
          };
        }
        const result = mexicoAguinaldo({ period, monthly: salary, days, start });
        return {
          ...base,
          amount: result.amount,
          mexico: {
            dailyWage: result.daily,
            aguinaldoDays: result.days,
            days: result.worked,
            yearDays: result.yearDays,
            uma: result.uma,
            umaFrom: result.umaFrom,
            exemptLimit: result.exemptLimit,
            minimumWage: result.minimumWage,
            exempt: result.exempt,
            taxable: result.taxable,
          },
        };
      },
    },
  ];
}
