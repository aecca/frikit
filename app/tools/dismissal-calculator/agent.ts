import type { AgentTool } from "~/lib/agent";
import { inputReader, localToday } from "~/lib/agent-input";
import type { Lang } from "~/lib/paths";
import { argentina, settleArgentina, settleUruguay, uruguay } from "./logic";

function scale(rows: readonly { upTo: number | null; value: number }[]) {
  return rows.map((row, index) => (row.upTo === null ? `${row.value} after` : `${row.value} up to ${row.upTo}${index === 0 ? " years" : ""}`)).join(", ");
}

const vacationScale = scale(argentina.vacations.scale.map((row) => ({ upTo: row.upTo, value: row.days })));

const noticeScale = scale(argentina.notice.employer.map((row) => ({ upTo: row.upTo, value: row.months })));

function argentinaTool(): AgentTool {
  const { firstDay, sac, vacations, severance, probationMonths, workerNoticeDays } = argentina;
  return {
    name: "calculate_argentina_settlement",
    description: `Works out the final settlement (liquidación final) in Argentina, like this page: what the employer owes when a job ends under the Ley de Contrato de Trabajo, with the text of Ley 27.802 in force since ${firstDay}. Service runs from the first day to the last, both included. On any exit it adds the days worked in the last month (the monthly salary divided by that month's days); the prorated aguinaldo (SAC: ${sac.share}% of the best monthly pay of the half-year, by the days worked in it); the prorated vacation of the year of the last day (calendar days by the years of service on 31 December: ${vacationScale}; in proportion to the part of the year worked); and the untaken vacation days of earlier years, each vacation day at the monthly salary divided by ${vacations.payDivisor}. On a dismissal without cause after the probation period (the first ${probationMonths} months, none when the job wasn't registered from the start) it adds the severance pay of article 245: one month of the base per year of service and fraction over ${severance.fractionMonths} months, at least ${severance.minimumMonths}. The base is the best normal and habitual monthly pay of the last year, without aguinaldo or vacation pay, with variable pay averaged over the last ${severance.variableMonths} months or the year, whichever is higher; a collective agreement's cap lowers it, but never below ${severance.capFloor}% of that pay. Unless notice was given, it also adds the pay in lieu of notice (months of salary by years of service: ${noticeScale}), the rest of the month when the last day isn't the month's last, and the aguinaldo on both. During probation nobody owes notice; on a resignation the worker must give ${workerNoticeDays} days of notice, which this tool doesn't subtract. Exits from ${firstDay} on. Amounts are gross, in Argentine pesos (ARS), rounded to cents. Returns start, end and reason; service (years, months, days); probation (true when the last day falls in the probation period); severance (null on a resignation or in probation, else best, cap, floor: the lowest base the cap allows, base, capped, floored, years of service counted and months paid); items, each with concept (severance, notice, noticeSac, integration, integrationSac, workedDays, sac, vacations or pendingVacations), amount, base and, where they apply, rate, divisor, days (vacation days have decimals), periodDays and months; and total.`,
    input: {
      type: "object",
      properties: {
        start: { type: "string", format: "date", description: "The worker's first day, YYYY-MM-DD." },
        end: { type: "string", format: "date", description: `The last day of the job, YYYY-MM-DD, from ${firstDay} on. Leave it out for today, like the page.` },
        reason: {
          type: "string",
          enum: argentina.reasons,
          default: "dismissal",
          description: "dismissal for a dismissal without cause, also when the worker considered themselves dismissed over the employer's serious fault; resignation for a resignation.",
        },
        monthlySalary: { type: "number", minimum: 0, description: "Gross monthly salary (sueldo bruto) in Argentine pesos (ARS), like 1500000." },
        bestSalary: {
          type: "number",
          minimum: 0,
          description: `Only for a dismissal: the best normal and habitual monthly pay of the last year, without aguinaldo or vacation pay, with variable pay averaged over the last ${severance.variableMonths} months or the year, whichever is higher. Leave it out to use monthlySalary.`,
        },
        bestSemesterSalary: {
          type: "number",
          minimum: 0,
          description: "The best monthly pay of the half-year of the last day, everything included, for the aguinaldo. Leave it out to use monthlySalary.",
        },
        agreementCap: {
          type: "number",
          minimum: 0,
          description: "Only for a dismissal: the collective agreement's monthly cap for severance pay (tope indemnizatorio). Leave it out when there's none or it isn't known.",
        },
        noticeGiven: {
          type: "boolean",
          default: false,
          description: "Only for a dismissal: true if the employer gave notice, so no pay in lieu of notice or rest of the month is owed.",
        },
        unregistered: {
          type: "boolean",
          default: false,
          description: "true if the employer didn't register the job from the first day, so there's no probation period.",
        },
        pendingVacationDays: { type: "number", minimum: 0, default: 0, description: "Untaken vacation days from earlier years. This year's are added on their own." },
      },
      required: ["start", "monthlySalary"],
    },
    readOnly: true,
    run: (input) => {
      const read = inputReader(input);
      const start = read.date("start");
      const end = read.date("end", localToday());
      const reason = read.choice("reason", argentina.reasons, "dismissal");
      const salary = read.amount("monthlySalary", 1500000);
      const bestSalary = read.optionalAmount("bestSalary", 1600000);
      const semesterSalary = read.optionalAmount("bestSemesterSalary", 1600000);
      const cap = read.optionalAmount("agreementCap", 2500000);
      const noticeGiven = read.flag("noticeGiven");
      const unregistered = read.flag("unregistered");
      const pendingVacationDays = read.amount("pendingVacationDays", 10, 0);
      if (end < firstDay) read.fail(`Send end from ${firstDay} on, the exits this tool covers.`, null);
      if (end < start) read.fail("end comes before start: send the first day as start and the last day as end.", null);
      const problem = read.problem();
      if (problem) return problem;
      const result = settleArgentina({ reason, start, end, salary, bestSalary, semesterSalary, cap, noticeGiven, unregistered, pendingVacationDays });
      return {
        start,
        end,
        reason,
        service: result.service,
        probation: result.probation,
        severance: result.severance,
        items: result.items,
        total: result.total,
      };
    },
  };
}

function uruguayTool(): AgentTool {
  const { firstDay, rules, aguinaldo, leave, dayWorker, dayWorkerDismissal } = uruguay;
  const { specials } = rules;
  return {
    name: "calculate_uruguay_settlement",
    description: `Works out the final settlement (liquidación final) in Uruguay, like this page: what the employer owes when a job ends. Service runs from the first day to the last, both included. On any exit it adds the pay of the days worked in the last month; the leave (licencia) earned in the calendar year of the last day (${leave.days} days a year, one more for every ${leave.extraEveryYears} years of seniority once the worker has ${leave.extraFromYears}, in proportion to the time worked; a day worker earns the year's days for every ${dayWorker.leaveYearDays} days worked) and the leave days of earlier years not taken, each leave day at 1/${leave.monthDays} of the monthly pay with the variable average or at the day wage plus the variable average, each with its salario vacacional (${rules.vacationPayPercent}% of the net leave day pay, after the worker's BPS, FONASA and FRL contributions and IRPF, which children and a dependent spouse lower); and the aguinaldo of the current half (1/${aguinaldo.divisor} of the pay earned in it; the halves start on ${aguinaldo.juneFrom} and ${aguinaldo.decemberFrom}, MM-DD), which a dismissal for notoria mala conducta loses. When the job ends before the earlier half's aguinaldo is due and it wasn't paid, it adds that half too. On a dismissal, not for notoria mala conducta, it adds the dismissal pay: a monthly worker gets a month's pay for each year or part of a year, up to ${rules.dismissalMaxMonths} months; a day worker gets ${dayWorkerDismissal.monthDays} days for each year, counted back from the last day, with ${dayWorkerDismissal.fullYearDays} days worked and ${dayWorkerDismissal.partialDays} days for every ${dayWorkerDismissal.partialPer} worked otherwise, up to ${rules.dayWorkerMaxDays} days, and only if some year has more than ${rules.dayWorkerMinDays} days worked. A domestic worker needs ${rules.domesticMinDays} calendar days in the job instead. Each month or day of dismissal pay can add the aguinaldo, leave and salario vacacional shares (incidences). Dismissal pay is paid ${specials.illness.times} times after a dismissal during an illness and ${specials.accident.times} times when the worker isn't taken back after a work accident or an occupational illness; pregnancy adds ${specials.pregnancy.months} months of pay and sexual harassment ${specials.harassment.months}. Seasonal (zafral) and fixed-term workers get no dismissal pay when the season or term ends. A day worker's days worked are estimated from daysPerWeek at ${dayWorker.weeksPerMonth} weeks a month unless sent. Exits from ${firstDay} on. Amounts are nominal, before the worker's contributions and taxes, in Uruguayan pesos (UYU), rounded to cents. Returns start, end, reason and payKind; service (years, months, days); month (from, worked: months and days in thirtieths, jornales: the days worked for a day worker or null, amount); leave (year, seniority, entitlement: the leave days a full year gives, days earned, jornales, dayPay, netDayPay, discountRate: the percent of contributions and IRPF taken off for the salario vacacional, leavePay, vacationPay, total); pendingLeave (days, leavePay, vacationPay, total); aguinaldo (half, year, from, to, worked, jornales, amount of the current half, lost, pending: the earlier half not due yet with half, year, from, to and payBy, or null, previous: its amount when unpaid or null, total); dismissal (null unless a dismissal, else entitled, base with pay, aguinaldo, leave, vacationPay and total, months for a monthly worker, days for a day worker, years: a day worker's years back from the last day with from, to, full, jornales and the days they pay, common, special with kind, times, months and amount, and total); and total.`,
    input: {
      type: "object",
      properties: {
        start: { type: "string", format: "date", description: "The worker's first day, YYYY-MM-DD." },
        end: { type: "string", format: "date", description: `The last day of the job, YYYY-MM-DD, from ${firstDay} on. Leave it out for today, like the page.` },
        reason: {
          type: "string",
          enum: uruguay.reasons,
          default: "dismissal",
          description:
            "dismissal for a dismissal, also when the worker considered themselves dismissed over the employer's serious fault; resignation for a resignation; misconduct for a dismissal for notoria mala conducta.",
        },
        payKind: {
          type: "string",
          enum: uruguay.payKinds,
          default: "monthly",
          description: "monthly for a worker paid by the month (mensual); daily for a worker paid by the day worked (jornalero).",
        },
        monthlySalary: { type: "number", minimum: 0, description: "For a monthly worker: the nominal monthly salary in Uruguayan pesos (UYU), like 45000." },
        dailyWage: { type: "number", minimum: 0, description: "For a day worker: the nominal day wage (jornal) in Uruguayan pesos (UYU), like 1500." },
        daysPerWeek: {
          type: "number",
          minimum: 1,
          maximum: 7,
          default: 6,
          description: "For a day worker: the days worked a week, to estimate the days worked that aren't sent. Decimals are fine, like 5.5.",
        },
        variablePay: {
          type: "number",
          minimum: 0,
          default: 0,
          description: `The average of variable pay, like overtime and commissions, over the last ${rules.dismissalAverageMonths} months: by the month for a monthly worker, by the day worked for a day worker.`,
        },
        domestic: { type: "boolean", default: false, description: "Only for a dismissal: true for a domestic worker." },
        special: {
          type: "string",
          enum: uruguay.specials,
          default: "none",
          description:
            "Only for a dismissal: illness for a dismissal during an illness or on the return from it; accident when the worker isn't taken back after a work accident or an occupational illness; pregnancy for a pregnant worker; harassment when the victim of sexual harassment considered the job ended by the employer; none otherwise.",
        },
        incidences: {
          type: "string",
          enum: uruguay.incidenceOptions,
          default: "all",
          description:
            "Only for a dismissal: what each month or day of dismissal pay adds. all adds the aguinaldo, leave and salario vacacional shares, like the page and most courts; aguinaldoAndLeave leaves out the salario vacacional; none adds nothing.",
        },
        pendingLeaveDays: { type: "number", minimum: 0, default: 0, description: "Leave days of earlier years not taken. The leave of the year of the last day is added on its own." },
        aguinaldoPaid: {
          type: "boolean",
          default: false,
          description: "true if the earlier half of the aguinaldo was already paid. It only matters when the job ends before that half is due; the result's aguinaldo.pending says which half.",
        },
        children: {
          type: "integer",
          minimum: 0,
          maximum: 99,
          default: 0,
          description: "Children who are minors in the worker's care, for the contributions and IRPF taken off for the salario vacacional.",
        },
        spouse: { type: "boolean", default: false, description: "true if a spouse or partner with no health coverage of their own is in the worker's care." },
        monthDays: { type: "number", minimum: 0, description: "For a day worker: the days worked in the month of the last day. Leave it out to estimate them, like the page." },
        halfDays: { type: "number", minimum: 0, description: "For a day worker: the days worked in the current aguinaldo half. Leave it out to estimate them, like the page." },
        yearDays: { type: "number", minimum: 0, description: "For a day worker: the days worked in the calendar year of the last day. Leave it out to estimate them, like the page." },
      },
      required: ["start"],
    },
    readOnly: true,
    run: (input) => {
      const read = inputReader(input);
      const start = read.date("start");
      const end = read.date("end", localToday());
      const reason = read.choice("reason", uruguay.reasons, "dismissal");
      const payKind = read.choice("payKind", uruguay.payKinds, "monthly");
      const daily = payKind === "daily";
      const pay = daily ? read.amount("dailyWage", 1500) : read.amount("monthlySalary", 45000);
      const daysPerWeek = read.amount("daysPerWeek", 6, 6);
      if (daily && (daysPerWeek < 1 || daysPerWeek > 7)) read.fail("Send daysPerWeek as a number from 1 to 7, like 6, or leave it out.", null);
      const variable = read.amount("variablePay", 5000, 0);
      const domestic = read.flag("domestic");
      const special = read.choice("special", uruguay.specials, "none");
      const incidences = read.choice("incidences", uruguay.incidenceOptions, "all");
      const pendingLeaveDays = read.amount("pendingLeaveDays", 10, 0);
      const aguinaldoPaid = read.flag("aguinaldoPaid");
      const children = read.whole("children", 0, 99, 0);
      const spouse = read.flag("spouse");
      const monthDays = read.optionalAmount("monthDays", 20);
      const halfDays = read.optionalAmount("halfDays", 120);
      const yearDays = read.optionalAmount("yearDays", 250);
      if (end < firstDay) read.fail(`Send end from ${firstDay} on, the exits this tool covers.`, null);
      if (end < start) read.fail("end comes before start: send the first day as start and the last day as end.", null);
      const problem = read.problem();
      if (problem) return problem;
      const result = settleUruguay({
        reason,
        start,
        end,
        payKind,
        pay,
        variable,
        daysPerWeek,
        domestic,
        special,
        incidences,
        pendingLeaveDays,
        aguinaldoPaid,
        children,
        spouse,
        monthDays,
        halfDays,
        yearDays,
      });
      const { month, leave: earned, aguinaldo: half, dismissal } = result;
      const { current } = half;
      return {
        start,
        end,
        reason,
        payKind,
        service: result.service,
        month: { from: month.from, worked: month.worked, jornales: month.jornales, amount: month.amount },
        leave: {
          year: Number(end.slice(0, 4)),
          seniority: earned.seniority,
          entitlement: earned.entitlement.total,
          days: earned.days,
          jornales: earned.jornales,
          dayPay: earned.dayPay,
          netDayPay: earned.netDayPay,
          discountRate: earned.discount.rate,
          leavePay: earned.leavePay,
          vacationPay: earned.vacationPay,
          total: earned.total,
        },
        pendingLeave: result.pendingLeave,
        aguinaldo: {
          half: current.period.half,
          year: current.period.year,
          from: current.from,
          to: current.to,
          worked: current.worked,
          jornales: current.jornales,
          amount: current.amount,
          lost: half.lost,
          pending: half.pending,
          previous: half.previous?.amount ?? null,
          total: half.amount,
        },
        dismissal: dismissal && {
          entitled: dismissal.entitled,
          base: dismissal.base,
          months: dismissal.months,
          days: dismissal.days,
          years: dismissal.years,
          common: dismissal.common,
          special: dismissal.special,
          total: dismissal.total,
        },
        total: result.total,
      };
    },
  };
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [argentinaTool(), uruguayTool()];
}
