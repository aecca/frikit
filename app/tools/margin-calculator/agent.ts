import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { calculateBreakeven, calculatePricing } from "./logic";

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "calculate_margin_and_breakeven",
      description: "Compute suggested selling price with VAT/commission to hit a target net margin, or compute break-even units.",
      input: {
        type: "object",
        properties: {
          unit_cost: { type: "number" },
          commission_pct: { type: "number" },
          tax_pct: { type: "number" },
          target_margin_pct: { type: "number" },
          fixed_costs: { type: "number" },
        },
        required: ["unit_cost", "target_margin_pct"],
      },
      readOnly: true,
      run: (input) => {
        const pricing = calculatePricing({
          unitCost: Number(input.unit_cost) || 0,
          shippingAndPack: 0,
          commissionPct: Number(input.commission_pct) || 0,
          fixedFee: 0,
          taxPct: Number(input.tax_pct) || 0,
          targetMarginPct: Number(input.target_margin_pct) || 25,
        });
        const breakeven =
          typeof input.fixed_costs === "number" && pricing.valid
            ? calculateBreakeven(input.fixed_costs, pricing.priceBeforeTax, pricing.totalVariableCost)
            : undefined;
        return { pricing, ...(breakeven ? { breakeven } : {}) };
      },
    },
  ];
}
