import type { AgentTool } from "~/lib/agent";
import { type InputReader, inputReader, localToday, nextYear } from "~/lib/agent-input";
import type { Lang } from "~/lib/paths";
import type { Pay } from "~/lib/uruguay-labor";
import {
  argentinaRules,
  argentinaVacations,
  countries,
  daysPerMonth,
  exemptUmaDays,
  firstYears,
  maximumPremium,
  mexicoRules,
  mexicoVacations,
  minimumPremium,
  type PayKind,
  payKinds,
  uruguayRules,
  uruguayVacations,
  weekLength,
  weeks,
} from "./logic";

const salaryExamples = { AR: 1_000_000, MX: 15000, UY: 50000 };

const wageExample = 2000;

const defaultWeek = weeks[0];

function argentinaScale() {
  return argentinaRules.scale.map((row) => (row.upTo === null ? `${row.days} after that` : `${row.days} up to ${row.upTo} years`)).join(", ");
}

function mexicoScale() {
  const { firstYear, yearlyIncrease, upTo, laterIncrease, every } = mexicoRules;
  return `${firstYear} days for the first year, ${yearlyIncrease} more each year up to ${firstYear + yearlyIncrease * (upTo - 1)} in year ${upTo}, then ${laterIncrease} more every ${every} years`;
}

function uruguayScale() {
  const { days, extraFromYears, extraEveryYears } = uruguayRules.leave;
  return `${days} days a year, plus one for every ${extraEveryYears} years of seniority once the worker has ${extraFromYears}`;
}

function wholeCount(read: InputReader, name: string, value: number) {
  return Number.isInteger(value) ? value : read.fail(`Send ${name} as a whole number, 0 or more, or leave it out.`, 0);
}

function uruguayPay(read: InputReader, payKind: PayKind): { pay: Pay; workedDays: number | null } {
  if (payKind === "monthly") return { pay: { kind: "monthly", salary: read.amount("monthlySalary", salaryExamples.UY), variable: 0 }, workedDays: null };
  const wage = read.amount("dailyWage", wageExample);
  const daysPerWeek = read.whole("daysPerWeek", 1, weekLength, defaultWeek);
  return { pay: { kind: "daily", wage, variable: 0, daysPerWeek }, workedDays: read.optionalAmount("workedDays", 250) };
}

export function agentTools(_lang: Lang): AgentTool[] {
  const { leave, dayWorker, vacationPay } = uruguayRules;
  return [
    {
      name: "calculate_vacation_pay",
      description: `Works out vacation days and vacation pay in Argentina (AR), Mexico (MX) or Uruguay (UY), like this page. In Argentina (Ley de Contrato de Trabajo arts. 150 to 155) the calendar days of rest depend on the years of service the worker would have on 31 December of the chosen year: ${argentinaScale()}. To get them the worker must work at least ${argentinaRules.minimumWorked} % of that year's business days, Monday to Friday or to Saturday and holidays included, counted from the start date or 1 January to 31 December; below that there is one day for every ${argentinaRules.workedDaysPerDay} days worked. Each day pays the monthly salary divided by ${argentinaRules.payDivisor}. In Mexico (Federal Labor Law arts. 76 and 80) vacation comes with each full year of service, on its anniversary in the chosen year: ${mexicoScale()}. Each day pays the monthly salary divided by ${daysPerMonth}, and the vacation premium adds at least ${minimumPremium} % of that pay. Up to ${exemptUmaDays} UMA a year of the premium is free of income tax (ISR, LISR art. 93 XIV), with the UMA in force on the anniversary or the latest one known. A worker paid the general minimum wage or less pays no ISR on the legal ${minimumPremium} % premium at all (LISR art. 93 I): minimumWage is general then, border when the day pay is at most the northern border zone's minimum (the same applies if the job is in that zone), and null otherwise. In Uruguay (Ley 12.590 and Ley 16.101) the leave earned in the chosen calendar year is taken in the next one: ${uruguayScale()}, counted on 31 December. A monthly worker who starts during the year earns a share for the months and days worked; a day worker earns the year's days times the days worked over ${dayWorker.leaveYearDays}, up to the year's days, with the days worked estimated at ${dayWorker.weeksPerMonth} weeks a month when left out. A leave day pays the monthly salary divided by ${leave.monthDays}, or the day wage. The salario vacacional adds ${vacationPay} % of the net leave day pay for each leave day: the day pay less the worker's pension, FONASA and FRL contributions and IRPF on a month's pay, with today's rates, the children and the spouse covered by FONASA. Mexico takes years from ${firstYears.MX}; all go up to next year. Amounts are gross, in the country's pesos (ARS, MXN or UYU), rounded to cents. Returns country, start, year; days (with decimals in Uruguay); dayPay; leavePay (what those days pay); total (with the premium in Mexico and the salario vacacional in Uruguay); argentina (seniority on 31 December in years, months and days; daysBySeniority; businessDays; workedDays; minimumWorkedDays; meetsMinimum; payDivisor) or null; mexico (anniversary; yearsOfService; premiumRate; vacationPremium; uma; exemptLimit; minimumWage; exemptPremium; taxablePremium) or null; and uruguay (payKind; seniority on 31 December; daysPerYear; worked, the time worked in the year in months and days; workedDays, a day worker's days worked or null; workedDaysEstimated; discountRate, the percent taken off the day pay; netDayPay; vacationPayPercent; vacationPay) or null.`,
      input: {
        type: "object",
        properties: {
          country: { type: "string", enum: countries, description: "AR for Argentina, MX for Mexico, UY for Uruguay." },
          start: { type: "string", format: "date", description: "The worker's first day, YYYY-MM-DD." },
          year: {
            type: "integer",
            description:
              "In Argentina, the year the vacation belongs to, whose 31 December sets the seniority. In Mexico, the year of the anniversary that earns it. In Uruguay, the year the leave is earned in. Leave it out for this year, like the page.",
          },
          payKind: {
            type: "string",
            enum: payKinds,
            default: "monthly",
            description: "Uruguay only: monthly for a monthly salary, daily for a day worker (jornalero).",
          },
          monthlySalary: {
            type: "number",
            minimum: 0,
            description: "Gross monthly salary in the country's pesos (ARS, MXN or UYU), like 1000000 in Argentina, 15000 in Mexico or 50000 in Uruguay. Not for a Uruguayan day worker.",
          },
          dailyWage: { type: "number", minimum: 0, description: `Uruguayan day workers only: the gross day wage (jornal) in UYU, like ${wageExample}.` },
          daysPerWeek: {
            type: "integer",
            minimum: 1,
            maximum: weekLength,
            default: defaultWeek,
            description: `In Argentina, ${weeks.join(" or ")}: ${weeks[0]} if the worker works Monday to Friday, ${weeks[1]} if Monday to Saturday. It sets the business days of the year. For a Uruguayan day worker, the days worked a week, from 1 to ${weekLength}, to estimate the days worked in the year.`,
          },
          workedDays: {
            type: "number",
            minimum: 0,
            description: "Uruguayan day workers only: the days worked in the chosen year. Leave it out to estimate them from daysPerWeek, like the page.",
          },
          children: { type: "integer", minimum: 0, default: 0, description: "Uruguay only: the worker's children under 18." },
          spouse: { type: "boolean", default: false, description: "Uruguay only: true if the worker's FONASA covers a spouse or partner who has no coverage of their own." },
          vacationPremiumRate: {
            type: "number",
            minimum: minimumPremium,
            maximum: maximumPremium,
            default: minimumPremium,
            description: `Mexico only: the vacation premium in percent of the vacation pay. The law gives at least ${minimumPremium}.`,
          },
        },
        required: ["country", "start"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const country = read.choice("country", countries);
        const start = read.date("start");
        const startYear = Number(start.slice(0, 4));
        const thisYear = Number(localToday().slice(0, 4));
        const year = read.whole("year", firstYears[country] ?? startYear, nextYear(), thisYear);
        const beforeStart = () => {
          if (year < startYear) read.fail("year comes before the start date: send the start date's year or a later one.", null);
        };
        if (country === "AR") {
          const monthlySalary = read.amount("monthlySalary", salaryExamples.AR);
          const daysPerWeek = read.choice("daysPerWeek", weeks, defaultWeek);
          beforeStart();
          const problem = read.problem();
          if (problem) return problem;
          const result = argentinaVacations({ start, year, monthlySalary, daysPerWeek });
          return {
            country,
            start,
            year,
            days: result.days,
            dayPay: result.dayPay,
            leavePay: result.total,
            total: result.total,
            argentina: {
              seniority: result.seniority,
              daysBySeniority: result.fullDays,
              businessDays: result.businessDays,
              workedDays: result.workedDays,
              minimumWorkedDays: result.minimumDays,
              meetsMinimum: result.complete,
              payDivisor: result.divisor,
            },
            mexico: null,
            uruguay: null,
          };
        }
        if (country === "UY") {
          const payKind = read.choice("payKind", payKinds, "monthly");
          const { pay, workedDays } = uruguayPay(read, payKind);
          const children = wholeCount(read, "children", read.amount("children", 2, 0));
          const spouse = read.flag("spouse");
          beforeStart();
          const problem = read.problem();
          if (problem) return problem;
          const result = uruguayVacations({ start, year, pay, workedDays, children, spouse, date: localToday() });
          return {
            country,
            start,
            year,
            days: result.days,
            dayPay: result.dayPay,
            leavePay: result.leavePay,
            total: result.total,
            argentina: null,
            mexico: null,
            uruguay: {
              payKind,
              seniority: result.service,
              daysPerYear: result.entitlement.total,
              worked: result.worked,
              workedDays: result.jornales,
              workedDaysEstimated: result.estimated,
              discountRate: result.discount.rate,
              netDayPay: result.netDayPay,
              vacationPayPercent: result.vacationPercent,
              vacationPay: result.vacationPay,
            },
          };
        }
        const monthlySalary = read.amount("monthlySalary", salaryExamples.MX);
        const premiumRate = read.amount("vacationPremiumRate", minimumPremium, minimumPremium);
        if (premiumRate < minimumPremium || premiumRate > maximumPremium) {
          read.fail(`Send vacationPremiumRate in percent from ${minimumPremium} to ${maximumPremium}, or leave it out for the legal ${minimumPremium}.`, null);
        }
        const result = mexicoVacations({ start, year, monthlySalary, premiumRate });
        if (result.yearsOfService < 1) {
          read.fail(`In Mexico vacation comes with each full year of service: send a year after the start date's, the first anniversary is ${result.firstAnniversary}.`, null);
        }
        const problem = read.problem();
        if (problem) return problem;
        return {
          country,
          start,
          year,
          days: result.days,
          dayPay: result.dayPay,
          leavePay: result.pay,
          total: result.total,
          argentina: null,
          mexico: {
            anniversary: result.anniversary,
            yearsOfService: result.yearsOfService,
            premiumRate: result.premiumRate,
            vacationPremium: result.premium,
            uma: result.uma,
            exemptLimit: result.exemptLimit,
            minimumWage: result.minimumWage,
            exemptPremium: result.exempt,
            taxablePremium: result.taxed,
          },
          uruguay: null,
        };
      },
    },
  ];
}
