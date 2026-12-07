import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { type Compounding, calculateCompound, evaluateFlows, type Flow, type RateKind, type Recovery, rateKinds } from "./logic";

const dayMs = 86_400_000;

const isoDay = (day: number) => new Date(day * dayMs).toISOString().slice(0, 10);

function dayOf(text: unknown) {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const time = Date.parse(`${text}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(text) ? time / dayMs : null;
}

function recoveryOut(value: Recovery | null) {
  if (!value) return null;
  return value.day === null ? { periods: value.periods } : { date: isoDay(value.day) };
}

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "calculate_compound_interest",
      description:
        "Simulate compound growth of an initial amount plus monthly contributions, with an optional inflation adjustment. The rate can be effective annual (TEA, APY), nominal annual (TNA, APR, compounded 12, 4 or 1 times a year) or effective monthly (TEM).",
      input: {
        type: "object",
        properties: {
          initial: { type: "number" },
          monthly_contribution: { type: "number" },
          rate_pct: { type: "number", description: "Interest rate in percent." },
          rate_kind: { type: "string", enum: [...rateKinds], description: "effective = TEA/APY, nominal = TNA/APR, monthly = TEM. Defaults to nominal." },
          compounds_per_year: { type: "integer", enum: [12, 4, 1], description: "Only for a nominal rate. Defaults to 12." },
          years: { type: "integer" },
          inflation_pct: { type: "number" },
        },
        required: ["initial", "rate_pct", "years"],
      },
      readOnly: true,
      run: (input) => {
        const kind: RateKind = rateKinds.includes(input.rate_kind as RateKind) ? (input.rate_kind as RateKind) : "nominal";
        const compounds = [12, 4, 1].includes(Number(input.compounds_per_year)) ? (Number(input.compounds_per_year) as Compounding) : 12;
        return calculateCompound({
          initial: Number(input.initial) || 0,
          monthlyContribution: Number(input.monthly_contribution) || 0,
          ratePct: Number(input.rate_pct) || 0,
          kind,
          compoundsPerYear: compounds,
          years: Number(input.years) || 10,
          inflationPct: Number(input.inflation_pct) || 0,
        });
      },
    },
    {
      name: "evaluate_npv_irr",
      description:
        "Compute the net present value (NPV/VAN), every internal rate of return (IRR/TIR), the payback period and the discounted payback for cash flows. The first flow is period 0 and isn't discounted. With dates it works like Excel's XNPV and XIRR: an annual rate over 365-day years from the first date.",
      input: {
        type: "object",
        properties: {
          cash_flows: { type: "array", items: { type: "number" }, description: "Cash flows, starting with the investment as a negative number." },
          dates: { type: "array", items: { type: "string" }, description: "Optional YYYY-MM-DD date for each cash flow." },
          discount_rate_pct: { type: "number", description: "Discount rate in percent: per period, or annual when dates are given." },
        },
        required: ["cash_flows", "discount_rate_pct"],
      },
      readOnly: true,
      run: (input) => {
        const amounts = Array.isArray(input.cash_flows) ? input.cash_flows.map(Number) : [];
        if (amounts.length < 2 || !amounts.every(Number.isFinite)) return { error: "Provide at least 2 numeric cash flows." };
        const rate = Number(input.discount_rate_pct);
        if (!Number.isFinite(rate) || rate <= -100) return { error: "Provide a discount rate above -100%." };
        let flows: Flow[] = amounts.map((amount) => ({ amount, day: null }));
        if (Array.isArray(input.dates) && input.dates.length > 0) {
          const days = input.dates.map(dayOf);
          if (days.length !== amounts.length || days.some((day) => day === null)) return { error: "Give one valid YYYY-MM-DD date per cash flow." };
          flows = amounts.map((amount, index) => ({ amount, day: days[index] })).sort((a, b) => (a.day ?? 0) - (b.day ?? 0));
        }
        const result = evaluateFlows(flows, rate);
        return {
          npv: result.npv,
          irrs: result.irrs,
          payback: recoveryOut(result.payback),
          discountedPayback: recoveryOut(result.discountedPayback),
          rows: result.rows.map(({ day, ...row }) => (day === null ? row : { date: isoDay(day), ...row })),
        };
      },
    },
  ];
}
