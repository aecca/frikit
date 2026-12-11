import type { AgentTool } from "~/lib/agent";
import { agentTools as feeTools } from "~/tools/fee-receipt-calculator/agent";
import { agentTools as minimumTools } from "~/tools/minimum-payment-calculator/agent";
import { countries as cardCountries, paces } from "~/tools/minimum-payment-calculator/logic";
import { agentTools as vatTools } from "~/tools/vat-calculator/agent";
import { countries as vatCountries } from "~/tools/vat-calculator/logic";
import { flag, list, number, object, text, whole } from "./schema";
import { fromLocalizedWebTools, fromWebTool, specFields } from "./web-tool";

const vatCountry = { enum: [...vatCountries] };

function inRates(web: AgentTool): AgentTool {
  return {
    ...web,
    description: `${web.description} Returns them in rates.`,
    run: async (input, signal) => ({ rates: await web.run(input, signal) }),
  };
}

const vat = fromLocalizedWebTools(vatTools);
const [fee] = feeTools("es");
const [minimum] = minimumTools("es");

export const moneyTools = [
  vat(
    "calculate_vat",
    specFields(
      "vat-calculator",
      "Add or take out VAT",
      object(
        {
          subtotal: number,
          tax: number,
          total: number,
          rate: number,
          tax_name: text,
          tax_in_price: flag,
          country: vatCountry,
          country_name: text,
          summary: text,
        },
        ["country", "country_name"],
      ),
    ),
  ),
  vat(
    "list_vat_rates",
    specFields(
      "vat-calculator",
      "List VAT rates by country",
      object({
        rates: list(
          object(
            {
              country: vatCountry,
              country_name: text,
              tax_name: text,
              rate: number,
              tax_in_price: flag,
              rate_on_subtotal: { type: "number", description: "Only where the tax is part of the price: the same tax as a percent of the subtotal." },
            },
            ["rate_on_subtotal"],
          ),
        ),
      }),
    ),
    inRates,
  ),
  fromWebTool(fee, specFields("fee-receipt-calculator", "Work out a Peru fee receipt", object({ gross: number, withholding: number, net: number }))),
  fromWebTool(
    minimum,
    specFields(
      "minimum-payment-calculator",
      "Work out a credit card's minimum payment",
      object({
        country: { enum: [...cardCountries] },
        minimumPayment: object({
          interest: number,
          vat: number,
          principal: number,
          amount: number,
          rule: { enum: ["balance", "limit", "factor", "floor", "percent", "lowest", "all"] },
        }),
        plans: list(
          object({
            plan: { enum: [...paces, "fixed"] },
            firstPayment: number,
            months: whole,
            interest: number,
            totalPaid: number,
            paidOff: flag,
          }),
        ),
      }),
    ),
  ),
];
