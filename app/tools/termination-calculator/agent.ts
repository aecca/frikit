import type { AgentTool } from "~/lib/agent";
import { inputReader, localToday } from "~/lib/agent-input";
import type { Lang } from "~/lib/paths";
import { yearsOf } from "../settlement-calculator/agent";
import { defaultNotice, notices, reasons, settle } from "./logic";

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "calculate_brazil_termination",
      description:
        "Works out termination pay in Brazil (verbas rescisórias) under the current CLT rules, like this page: gross amounts before INSS and IRRF, which the employer pays within 10 days after the contract ends. The monthly pay is the salary plus the average overtime and extras. It adds the salary balance for the days worked in the last month (a full month counts as 30, on the salary alone); the notice paid in lieu (aviso prévio indenizado) of 30 days plus 3 per full year of service, up to 90, on a dismissal without cause, or half of it on a mutual agreement; the 13th salary, a twelfth of the monthly pay per month of the year with 15 or more days worked, counting the notice paid in lieu and leaving out a year whose 13th was already due (a last day on December 20 or later); the prorated vacation plus a third, a twelfth per month of the current vacation period, counted the same way; expired vacation days plus a third, paid twice for doubled days; and the FGTS fine, 40 % on a dismissal without cause or 20 % on a mutual agreement, on the FGTS balance plus the 8 % deposits due on the balance, notice and 13th salary, paid into the FGTS account. On a resignation without serving the notice, a month's pay is deducted, never more than what is owed. A dismissal for cause pays no 13th salary or prorated vacation, and neither it nor the end of a trial or fixed-term contract has notice or fine. Amounts are in reais (R$), rounded to cents. Returns start and end; service as years, months and days; projectedEnd, the date the contract ends counting the notice paid in lieu; salaryBalance (days, amount); noticePay (days, amount) and fullNoticeDays; thirteenthSalary, one entry per year (year, months, amount; if the first installment was already paid, it is deducted from this); vacation (months, amount); expiredVacation (days, doubledDays, amount); fgtsFine (rate in percent, amount, missingBalance: true when the fine applies but fgtsBalance wasn't sent, so it isn't added); noticeDeduction; and total.",
      input: {
        type: "object",
        properties: {
          start: { type: "string", format: "date", description: "The worker's first day, YYYY-MM-DD." },
          end: {
            type: "string",
            format: "date",
            description:
              "The last day worked, YYYY-MM-DD: with the notice paid in lieu, the last day before the notice; with the notice worked, its last day. Leave it out for today, like the page.",
          },
          reason: {
            type: "string",
            enum: reasons,
            default: "dismissal",
            description:
              "Why the contract ended: dismissal (without cause), resignation, agreement (mutual agreement, article 484-A), cause (dismissal for cause) or term (end of a trial or fixed-term contract).",
          },
          notice: {
            type: "string",
            enum: notices,
            description:
              "On a dismissal or an agreement: paid (paid in lieu, the default) or worked. On a resignation: worked (the worker served it, the default) or paid (the worker didn't serve it, so a month's pay is deducted). Ignored for cause and term.",
          },
          salary: { type: "number", minimum: 0, description: "Gross monthly salary in reais (R$), like 3000." },
          variablePay: {
            type: "number",
            minimum: 0,
            default: 0,
            description: "The monthly average of overtime and other regular extras on top of the salary, in reais.",
          },
          fgtsBalance: {
            type: "number",
            minimum: 0,
            description:
              "The FGTS balance for termination purposes (saldo para fins rescisórios, in the FGTS app), in reais. Needed for the fine on a dismissal or an agreement; leave it out if unknown and the fine is left out.",
          },
          expiredVacationDays: {
            type: "integer",
            minimum: 0,
            default: 0,
            description: "Vacation days from completed vacation periods not taken yet.",
          },
          doubledVacationDays: {
            type: "integer",
            minimum: 0,
            default: 0,
            description: "How many of those days are past the 12-month deadline to take them, so they are paid twice. At most expiredVacationDays.",
          },
        },
        required: ["start", "salary"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const start = read.date("start");
        const end = read.date("end", localToday());
        const reason = read.choice("reason", reasons, "dismissal");
        const notice = read.choice("notice", notices, defaultNotice(reason));
        const salary = read.amount("salary", 3000);
        const variable = read.amount("variablePay", 500, 0);
        const fgts = read.optionalAmount("fgtsBalance", 5000);
        const expiredDays = read.days("expiredVacationDays");
        const doubleDays = read.days("doubledVacationDays");
        if (end < start) read.fail("end comes before start: send the first day as start and the last day as end.", null);
        if (doubleDays > expiredDays) read.fail("doubledVacationDays can't be more than expiredVacationDays: doubled days are part of the expired ones.", null);
        const problem = read.problem();
        if (problem) return problem;
        const result = settle({ start, end, salary, variable, reason, notice, fgts, expiredDays, doubleDays });
        return {
          start,
          end,
          service: yearsOf(result.service),
          projectedEnd: result.projected,
          salaryBalance: result.balance,
          noticePay: { days: result.notice.days, amount: result.notice.amount },
          fullNoticeDays: result.notice.full,
          thirteenthSalary: result.thirteenth,
          vacation: result.vacations,
          expiredVacation: { days: result.expired.days, doubledDays: result.expired.double, amount: result.expired.amount },
          fgtsFine: { rate: result.fine.rate * 100, amount: result.fine.amount, missingBalance: result.fine.missing },
          noticeDeduction: result.discount,
          total: result.total,
        };
      },
    },
  ];
}
