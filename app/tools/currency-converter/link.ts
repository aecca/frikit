import { type ArsKind, arsKinds } from "~/lib/fx-client";
import { choice, type Fields, numberText } from "~/lib/link-state";
import { currencies, type HistoryKey, historyKeys, type QuoteMode } from "./logic";

export const ranges = ["7", "30", "90", "365"] as const;

export type Days = (typeof ranges)[number];

export type LinkValues = { amount: string; from: string; to: string; quote: QuoteMode; ars: ArsKind; chart: HistoryKey; days: Days };

export const linkFields: Fields<LinkValues> = {
  amount: numberText(),
  from: choice(currencies.map((currency) => currency.code)),
  to: choice(currencies.map((currency) => currency.code)),
  quote: choice<QuoteMode>(["buy", "mid", "sell"]),
  ars: choice(arsKinds),
  chart: choice(historyKeys),
  days: choice(ranges),
};
