import type { AgentTool } from "~/lib/agent";
import { inputReader, localToday, nextYear } from "~/lib/agent-input";
import type { Lang } from "~/lib/paths";
import { exits, firstDay, settle } from "./logic";

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "calculate_mexico_finiquito",
      description: `Works out a finiquito in Mexico, with the liquidación when the worker is dismissed, like this page: what the employer owes when a job ends under the Federal Labor Law. The daily wage is the monthly salary divided by 30. It adds unpaid days worked; the aguinaldo prorated by the days worked in the calendar year of the last day; the vacation of the current year of service prorated by its days (12 days the first year, 2 more each year up to 20 in the fifth, then 2 more every 5 years) and the unused vacation days, with the vacation premium on both; the seniority premium of 12 days per year of service, prorated, on a daily wage kept between one and two minimum wages of the zone, owed on any exit except a resignation before 15 years; three months of the integrated daily wage on an unjustified dismissal or when leaving over the employer's fault; and 20 days of the integrated daily wage per year of service when leaving over the employer's fault (on an unjustified dismissal they are owed only if the employer refuses to take the worker back, so they aren't added). The integrated daily wage adds to the daily wage its share of aguinaldo and vacation premium. The minimum wage is the one in force on the last day, or the latest one known. Exits from ${firstDay} to the end of next year. Amounts are gross, before income tax (ISR), in Mexican pesos (MXN), rounded to cents. Returns start and end; service (full years, and days of the current one); dailyWage; integratedDailyWage; unpaidWages, aguinaldo, vacation and unusedVacation (days, amount; vacation days have decimals and aguinaldo days are the days worked in the year); vacationPremium; seniorityPremium (amount, dailyBase, capped: true when the wage was above two minimum wages); threeMonthsPay; twentyDaysPerYear; and total.`,
      input: {
        type: "object",
        properties: {
          start: { type: "string", format: "date", description: "The worker's first day, YYYY-MM-DD." },
          end: {
            type: "string",
            format: "date",
            description: `The last day worked, YYYY-MM-DD, from ${firstDay} to the end of next year. Leave it out for today, like the page.`,
          },
          exit: {
            type: "string",
            enum: exits,
            default: "resignation",
            description:
              "Why the job ends: resignation (the worker leaves), justified (dismissal for a fault in article 47), unjustified (dismissal without just cause or without written notice) or constructive (the worker leaves over a serious fault by the employer, article 51).",
          },
          monthlySalary: { type: "number", minimum: 0, description: "Gross monthly salary in Mexican pesos (MXN), like 15000." },
          aguinaldoDays: {
            type: "number",
            minimum: 0,
            maximum: 365,
            default: 15,
            description: "Days of salary paid as aguinaldo each year. The law gives at least 15.",
          },
          vacationPremiumRate: {
            type: "number",
            minimum: 0,
            maximum: 100,
            default: 25,
            description: "The vacation premium in percent of the vacation pay. The law gives at least 25.",
          },
          unusedVacationDays: {
            type: "integer",
            minimum: 0,
            default: 0,
            description: "Vacation days from completed years of service not taken yet.",
          },
          unpaidDays: { type: "integer", minimum: 0, default: 0, description: "Days worked and not paid yet." },
          borderZone: {
            type: "boolean",
            default: false,
            description: "true if the job is in the northern border free zone, which has its own, higher minimum wage for the seniority premium.",
          },
          aguinaldoPaid: {
            type: "boolean",
            default: false,
            description: "Only for a last day in December: true if that year's aguinaldo was already paid, so it isn't added again.",
          },
        },
        required: ["start", "monthlySalary"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const start = read.date("start");
        const end = read.date("end", localToday());
        const exit = read.choice("exit", exits, "resignation");
        const monthly = read.amount("monthlySalary", 15000);
        const bonusDays = read.amount("aguinaldoDays", 15, 15);
        const vacationRate = read.amount("vacationPremiumRate", 25, 25);
        const pendingDays = read.days("unusedVacationDays");
        const unpaidDays = read.days("unpaidDays");
        const border = read.flag("borderZone");
        const bonusPaid = read.flag("aguinaldoPaid");
        const lastDay = `${nextYear()}-12-31`;
        if (bonusDays > 365) read.fail("Send aguinaldoDays from 0 to 365, like 15, or leave it out.", null);
        if (vacationRate > 100) read.fail("Send vacationPremiumRate in percent from 0 to 100, like 25, or leave it out.", null);
        if (end < firstDay || end > lastDay) read.fail(`Send end from ${firstDay} to ${lastDay}, the exits this tool covers.`, null);
        if (end < start) read.fail("end comes before start: send the first day as start and the last day as end.", null);
        const problem = read.problem();
        if (problem) return problem;
        const result = settle({ start, end, monthly, exit, bonusDays, vacationRate: vacationRate / 100, pendingDays, unpaidDays, border, bonusPaid });
        return {
          start,
          end,
          service: result.service,
          dailyWage: result.daily,
          integratedDailyWage: result.integrated,
          unpaidWages: result.unpaid,
          aguinaldo: { days: result.bonus.days, amount: result.bonus.amount },
          vacation: result.vacations,
          unusedVacation: result.pending,
          vacationPremium: result.vacationBonus,
          seniorityPremium: { amount: result.seniority.amount, dailyBase: result.seniority.base, capped: result.seniority.capped },
          threeMonthsPay: result.threeMonths,
          twentyDaysPerYear: result.twentyDays,
          total: result.total,
        };
      },
    },
  ];
}
