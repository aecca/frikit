import type { AgentTool } from "~/lib/agent";
import { numberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { calculateLoan, type Field, maxMonths, problemOf, type RateKind } from "./logic";

const rateTypes: Record<string, RateKind> = {
  effective_annual: "effective",
  nominal_annual: "nominal",
  monthly: "monthly",
};

const problems: Record<Field, string> = {
  amount: "Send amount as a number greater than 0 and under 1,000,000,000,000, like 10000.",
  rate: "Send rate as a percentage from 0 to 1000 (0 to 100 for a monthly rate), like 15 for 15 %.",
  months: `Send months as a whole number from 1 to ${maxMonths}.`,
  fees: "Send monthly_fees as a number of 0 or more, or leave it out.",
};

const summaries: Record<Lang, (months: number, payment: string, interest: string, total: string) => string> = {
  es: (months, payment, interest, total) =>
    `${months === 1 ? "1 cuota" : `${months} cuotas`} de ${payment}. Intereses: ${interest}. Total a pagar: ${total}.`,
  pt: (months, payment, interest, total) =>
    `${months === 1 ? "1 parcela" : `${months} parcelas`} de ${payment}. Juros: ${interest}. Total a pagar: ${total}.`,
  en: (months, payment, interest, total) =>
    `${months === 1 ? "1 payment" : `${months} payments`} of ${payment}. Interest: ${interest}. Total paid: ${total}.`,
};

function percent(fraction: number) {
  return Number((fraction * 100).toPrecision(10));
}

export function agentTools(lang: Lang): AgentTool[] {
  const locale = numberLocale(lang);
  const money = (cents: number) =>
    (cents / 100).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return [
    {
      name: "calculate_loan",
      description:
        "Works out a fixed-installment loan (French system), like this page. The rate can be an effective annual rate (TEA, used in Peru, Colombia and Chile), a nominal annual rate (TNA or APR, used in Argentina and Mexico, divided by 12) or a monthly rate. Returns monthly_payment (with monthly fees included), last_payment (the last one absorbs the cents of rounding), monthly_rate and effective_annual_rate in percent, total_interest, total_fees, total_paid and summary (a line a person can read). Send schedule: true to also get every month's payment, interest, principal, fees and remaining balance. Amounts are rounded to cents each month.",
      input: {
        type: "object",
        properties: {
          amount: { type: "number", description: "The amount borrowed, like 10000." },
          rate: { type: "number", description: "The interest rate in percent, like 15 for 15 %." },
          rate_type: {
            type: "string",
            enum: Object.keys(rateTypes),
            description: "effective_annual for a TEA, nominal_annual for a TNA or APR, monthly for a monthly rate.",
          },
          months: { type: "integer", description: `The term in months, from 1 to ${maxMonths}.` },
          monthly_fees: { type: "number", description: "Insurance and fees charged every month, as an amount. Defaults to 0." },
          schedule: { type: "boolean", description: "true to include the month-by-month table. Defaults to false." },
        },
        required: ["amount", "rate", "rate_type", "months"],
      },
      readOnly: true,
      run: (input) => {
        const kind = typeof input.rate_type === "string" ? rateTypes[input.rate_type] : undefined;
        if (!kind) return { error: "Send rate_type as effective_annual (TEA), nominal_annual (TNA or APR) or monthly." };
        const number = (value: unknown) => (typeof value === "number" ? value : Number.NaN);
        const loanInput = {
          amount: number(input.amount),
          rate: number(input.rate),
          kind,
          months: number(input.months),
          fees: input.monthly_fees === undefined ? 0 : number(input.monthly_fees),
        };
        const problem = problemOf(loanInput);
        if (problem) return { error: problems[problem] };
        const loan = calculateLoan(loanInput);
        return {
          monthly_payment: loan.payment / 100,
          last_payment: loan.lastPayment / 100,
          monthly_rate: percent(loan.monthlyRate),
          effective_annual_rate: percent(loan.effectiveRate),
          total_interest: loan.interest / 100,
          total_fees: loan.fees / 100,
          total_paid: loan.total / 100,
          summary: summaries[lang](loanInput.months, money(loan.payment), money(loan.interest), money(loan.total)),
          ...(input.schedule === true
            ? {
                schedule: loan.rows.map((row) => ({
                  month: row.month,
                  payment: row.payment / 100,
                  interest: row.interest / 100,
                  principal: row.principal / 100,
                  fees: row.fees / 100,
                  balance: row.balance / 100,
                })),
              }
            : {}),
        };
      },
    },
  ];
}
