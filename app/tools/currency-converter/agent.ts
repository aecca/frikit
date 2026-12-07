import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import { type ArsKind, arsKinds, loadFxBoard, savedBoard, sourceNames } from "~/lib/fx-client";
import type { Lang } from "~/lib/paths";
import { convert, type QuoteMode } from "./logic";

const modes: QuoteMode[] = ["mid", "buy", "sell"];

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "convert_currency",
      description:
        "Convert an amount between USD and LATAM or world currencies with today's rates. Every rate used comes with its source and date. If today's rates can't be loaded, it uses saved rates and marks them as saved.",
      input: {
        type: "object",
        properties: {
          amount: { type: "number", description: "Amount to convert, e.g. 100." },
          from: { type: "string", description: "3-letter currency code, e.g. USD, PEN, MXN, BRL, EUR." },
          to: { type: "string", description: "Target 3-letter currency code, e.g. PEN, USD, ARS." },
          quote: { type: "string", enum: modes, description: "USD price to use where buy and sell exist (PEN, BRL, ARS). Default mid." },
          argentina_rate: {
            type: "string",
            enum: [...arsKinds],
            description: "Dollar used for ARS: oficial, blue, bolsa (MEP), contadoconliqui (CCL) or tarjeta. Default oficial.",
          },
        },
        required: ["amount", "from", "to"],
      },
      readOnly: true,
      run: async (input) => {
        const amount = typeof input.amount === "number" ? input.amount : Number.NaN;
        const from = typeof input.from === "string" ? input.from.trim().toUpperCase() : "";
        const to = typeof input.to === "string" ? input.to.trim().toUpperCase() : "";
        const mode = modes.find((value) => value === input.quote) ?? "mid";
        const kind: ArsKind = arsKinds.find((value) => value === input.argentina_rate) ?? "oficial";
        if (!Number.isFinite(amount) || !/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) {
          return { error: "Send a numeric amount and 3-letter from/to currency codes." };
        }
        const board = (await loadFxBoard()) ?? savedBoard();
        const conversion = convert(board, amount, from, to, mode, kind);
        if (conversion.result === null) return { error: `No rate available for ${conversion.missing.join(", ")}.` };
        return {
          amount,
          from,
          to,
          converted: Number(conversion.result.toFixed(4)),
          rate: Number(conversion.unit.toPrecision(8)),
          quote: mode,
          ...(from === "ARS" || to === "ARS" ? { argentina_rate: kind } : {}),
          rates: conversion.legs.map(({ code, quote }) => ({
            currency: code,
            per_usd: quote.rate,
            ...(quote.buy !== undefined && quote.sell !== undefined ? { buy: quote.buy, sell: quote.sell } : {}),
            source: quote.source === "saved" ? "saved rate, today's could not be loaded" : sourceNames[quote.source],
            date: quote.date,
          })),
        };
      },
    },
  ];
}
