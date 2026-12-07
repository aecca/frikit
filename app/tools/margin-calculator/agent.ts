import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { breakeven, priceForMargin, type SaleCosts, saleAt } from "./logic";

const costProperties = {
  unit_cost: { type: "number", description: "Cost of the product per unit." },
  shipping_and_packaging: { type: "number", description: "Shipping and packaging per unit." },
  fee_pct: { type: "number", description: "Percentage the payment processor or marketplace takes from the final price." },
  fixed_fee: { type: "number", description: "Fixed fee per sale." },
  tax_pct: { type: "number", description: "VAT or sales tax included in the final price, in percent." },
};

function costsOf(input: Record<string, unknown>): SaleCosts {
  return {
    unitCost: Number(input.unit_cost) || 0,
    shippingAndPack: Number(input.shipping_and_packaging) || 0,
    commissionPct: Number(input.fee_pct) || 0,
    fixedFee: Number(input.fixed_fee) || 0,
    taxPct: Number(input.tax_pct) || 0,
  };
}

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "price_for_target_margin",
      description:
        "Find the final selling price (tax included) that leaves a target net margin, measured on the price before tax, after product cost, shipping, a percentage fee on the final price and a fixed fee per sale.",
      input: {
        type: "object",
        properties: { ...costProperties, target_margin_pct: { type: "number", description: "Net profit as a percentage of the price before tax." } },
        required: ["unit_cost", "target_margin_pct"],
      },
      readOnly: true,
      run: (input) => priceForMargin(costsOf(input), Number(input.target_margin_pct) || 0) ?? { error: "No price reaches that margin with these fees and tax." },
    },
    {
      name: "margin_of_price",
      description:
        "Given a final selling price (tax included), return the net profit per sale, the margin on the price before tax and the markup on product cost, after the same costs, fees and tax.",
      input: {
        type: "object",
        properties: { ...costProperties, price_with_tax: { type: "number" } },
        required: ["unit_cost", "price_with_tax"],
      },
      readOnly: true,
      run: (input) => saleAt(costsOf(input), Number(input.price_with_tax) || 0),
    },
    {
      name: "break_even",
      description: "Units and revenue needed to cover monthly fixed costs, given the unit price before tax and the variable cost per unit.",
      input: {
        type: "object",
        properties: { fixed_costs: { type: "number" }, unit_price: { type: "number" }, unit_variable_cost: { type: "number" } },
        required: ["fixed_costs", "unit_price", "unit_variable_cost"],
      },
      readOnly: true,
      run: (input) =>
        breakeven(Number(input.fixed_costs) || 0, Number(input.unit_price) || 0, Number(input.unit_variable_cost) || 0) ?? {
          error: "The unit price must be higher than the variable cost per unit.",
        },
    },
  ];
}
