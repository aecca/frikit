import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { calculateCompound, evaluateCashFlows } from "./logic";

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "calculate_compound_interest",
      description: "Simulate compound interest growth with monthly contributions and optional inflation adjustment.",
      input: {
        type: "object",
        properties: {
          initial: { type: "number" },
          monthly_contribution: { type: "number" },
          annual_rate_pct: { type: "number" },
          years: { type: "integer" },
          inflation_pct: { type: "number" },
        },
        required: ["initial", "annual_rate_pct", "years"],
      },
      readOnly: true,
      run: (input) =>
        calculateCompound({
          initial: Number(input.initial) || 0,
          monthlyContribution: Number(input.monthly_contribution) || 0,
          annualRatePct: Number(input.annual_rate_pct) || 0,
          years: Number(input.years) || 10,
          inflationPct: Number(input.inflation_pct) || 0,
          compoundsPerYear: 12,
        }),
    },
    {
      name: "evaluate_npv_irr",
      description: "Compute Net Present Value (NPV/VAN), Internal Rate of Return (IRR/TIR), and payback period for cash flows.",
      input: {
        type: "object",
        properties: {
          cash_flows: { type: "array", items: { type: "number" }, description: "Cash flows starting at t=0 (negative initial outlay)." },
          discount_rate_pct: { type: "number", description: "Discount rate / WACC in percent." },
        },
        required: ["cash_flows", "discount_rate_pct"],
      },
      readOnly: true,
      run: (input) => {
        const flows = Array.isArray(input.cash_flows) ? input.cash_flows.map(Number).filter(Number.isFinite) : [];
        if (flows.length < 2) return { error: "Provide at least 2 numeric cash flows." };
        return evaluateCashFlows(flows, Number(input.discount_rate_pct) || 0);
      },
    },
  ];
}
