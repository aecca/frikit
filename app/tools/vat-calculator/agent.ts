import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import { formatNumber, numberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { calculateVat, countries, maxAmount, type Mode, rateOnSubtotal, toCents, validRate, vat } from "./logic";

const modes: Mode[] = ["add", "remove"];

function tidy(value: number) {
  return Number(value.toPrecision(12));
}

const amountFormats = new Map<string, Intl.NumberFormat>();

function amountFormat(locale: string) {
  let format = amountFormats.get(locale);
  if (!format) {
    format = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    amountFormats.set(locale, format);
  }
  return format;
}

export function agentTools(lang: Lang, messages: Messages): AgentTool[] {
  const { countries: names, genericTax } = messages.tools["vat-calculator"];
  const locale = numberLocale(lang);
  const amounts = amountFormat(locale);
  const money = (cents: number) => amounts.format(cents / 100);

  return [
    {
      name: "calculate_vat",
      description:
        "Adds VAT (IVA, IGV, ITBIS, ITBMS or ISV) to an amount or takes it out of a total, like this page, with a country's standard rate or a rate you give. Returns subtotal (without the tax), tax and total, rounded to cents so subtotal plus tax always equals total, plus rate, tax_name, tax_in_price and summary (a line a person can read). In Bolivia the 13 % IVA is part of the price, so it is 13 % of the total, not of the subtotal; tax_in_price says so. Use list_vat_rates to see every country's rate.",
      input: {
        type: "object",
        properties: {
          amount: {
            type: "number",
            description: "The amount: the price before tax when mode is add, the price with tax when mode is remove.",
          },
          mode: { type: "string", enum: modes, description: "add puts the tax on top of the amount; remove takes it out." },
          country: {
            type: "string",
            enum: countries,
            description: "Two-letter country code whose standard rate and tax name to use, like pe for Peru's IGV.",
          },
          rate: {
            type: "number",
            description: "The rate in percent, like 18, from 0 to under 100. Overrides the country's standard rate, for reduced rates.",
          },
        },
        required: ["amount", "mode"],
      },
      readOnly: true,
      run: (input) => {
        const { amount } = input;
        if (typeof amount !== "number" || !Number.isFinite(amount) || Math.abs(amount) >= maxAmount)
          return { error: "Send amount as a number under 1,000,000,000,000, like 1250.5." };
        const mode = modes.find((candidate) => candidate === input.mode);
        if (!mode) return { error: "Send mode as add, to put the tax on top, or remove, to take it out of a total." };
        const country = countries.find((candidate) => candidate === input.country);
        if (input.country !== undefined && !country)
          return { error: "Send country as a two-letter code from the list, like pe or mx, or leave it out and send rate." };
        if (input.rate !== undefined && (typeof input.rate !== "number" || !validRate(input.rate)))
          return { error: "Send rate as a number from 0 to under 100, like 18 for 18 %." };
        const rate = typeof input.rate === "number" ? input.rate : country ? vat[country].rate : null;
        if (rate === null) return { error: "Send country, like pe, or rate, like 18, so the tool knows which rate to use." };
        const taxName = country ? vat[country].tax : genericTax;
        const inPrice = country ? vat[country].inPrice : false;
        const result = calculateVat(toCents(amount), rate, mode, inPrice);
        return {
          subtotal: result.subtotal / 100,
          tax: result.tax / 100,
          total: result.total / 100,
          rate,
          tax_name: taxName,
          tax_in_price: inPrice,
          ...(country ? { country, country_name: names[country] } : {}),
          summary: `Subtotal ${money(result.subtotal)} + ${taxName} ${formatNumber(rate, locale)} % ${money(result.tax)} = total ${money(result.total)}`,
        };
      },
    },
    {
      name: "list_vat_rates",
      description:
        "Lists the standard VAT rate of each country this page knows, as of December 2026: code, country name, tax name (IVA, IGV, ITBIS, ITBMS or ISV), rate in percent, and tax_in_price, true where the tax is part of the price (Bolivia). Reduced rates are not listed.",
      input: { type: "object", properties: {} },
      readOnly: true,
      run: () =>
        countries.map((country) => ({
          country,
          country_name: names[country],
          tax_name: vat[country].tax,
          rate: vat[country].rate,
          tax_in_price: vat[country].inPrice,
          ...(vat[country].inPrice ? { rate_on_subtotal: tidy(rateOnSubtotal(vat[country].rate)) } : {}),
        })),
    },
  ];
}
