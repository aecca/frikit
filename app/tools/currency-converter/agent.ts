import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { convertAmount, fallbackLatest } from "./logic";

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "convert_currency",
      description: "Convert an amount between USD and major LATAM/world currencies using reference exchange rates.",
      input: {
        type: "object",
        properties: {
          amount: { type: "number", description: "Amount to convert, e.g. 100." },
          from: { type: "string", description: "3-letter currency code, e.g. USD, PEN, MXN, BRL, EUR." },
          to: { type: "string", description: "Target 3-letter currency code, e.g. PEN, USD, MXN." },
        },
        required: ["amount", "from", "to"],
      },
      readOnly: true,
      run: (input) => {
        const amount = typeof input.amount === "number" ? input.amount : Number.NaN;
        const from = typeof input.from === "string" ? input.from.toUpperCase() : "";
        const to = typeof input.to === "string" ? input.to.toUpperCase() : "";
        if (!Number.isFinite(amount) || !from || !to) return { error: "Send numeric amount and 3-letter from/to currency codes." };
        const converted = convertAmount(amount, from, to, fallbackLatest.rates);
        if (converted === 0 && amount !== 0) return { error: `Unsupported currency pair: ${from}/${to}` };
        return { amount, from, to, converted: Number(converted.toFixed(4)), rate: Number(convertAmount(1, from, to, fallbackLatest.rates).toFixed(6)) };
      },
    },
  ];
}
