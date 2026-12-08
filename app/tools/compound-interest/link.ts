import { choice, type Field, type Fields, isDay, isPlainNumber, numberText, plainNumber, shownNumber } from "~/lib/link-state";
import { parseNumber } from "~/lib/numbers";
import { type Flow, type RateKind, rateKinds, readFlows } from "./logic";

export type Mode = "compound" | "irr";

export type Frequency = "12" | "4" | "1";

export type LinkValues = {
  mode: Mode;
  initial: string;
  monthly: string;
  rate: string;
  kind: RateKind;
  freq: Frequency;
  years: string;
  inflation: string;
  discount: string;
  flows: string;
};

export const start: LinkValues = {
  mode: "compound",
  initial: "10000",
  monthly: "500",
  rate: "9.5",
  kind: "nominal",
  freq: "12",
  years: "15",
  inflation: "3",
  discount: "10",
  flows: "-50000\n16000\n18000\n21000\n24000",
};

const dayMs = 86_400_000;

const mostFlows = 240;

function isoOf(day: number) {
  return new Date(day * dayMs).toISOString().slice(0, 10);
}

function shownAmount(text: string, locale: string) {
  const shown = shownNumber(text, locale);
  return /[.,]\d{3}$/.test(shown) ? `${shown}0` : shown;
}

function sameFlows(found: Flow[], expected: Flow[]) {
  return found.length === expected.length && found.every((flow, index) => flow.amount === expected[index].amount && flow.day === expected[index].day);
}

const flowsField: Field<string> = {
  write: (text, locale) => {
    if (!text.trim()) return "";
    const reading = readFlows(text, locale);
    if (reading.problem !== null || reading.flows.length > mostFlows) return undefined;
    const items = reading.flows.map((flow) => {
      const amount = plainNumber(flow.amount);
      return amount === undefined || flow.day === null ? amount : `${isoOf(flow.day)}:${amount}`;
    });
    return items.every((item) => item !== undefined) ? items.join(",") : undefined;
  },
  read: (text, locale) => {
    if (!text) return "";
    const items = text.split(",");
    if (items.length > mostFlows) return undefined;
    const lines: string[] = [];
    const expected: Flow[] = [];
    for (const item of items) {
      const match = /^(?:(\d{4}-\d{2}-\d{2}):)?([^:]+)$/.exec(item);
      if (!match || !isPlainNumber(match[2]) || (match[1] !== undefined && !isDay(match[1]))) return undefined;
      const [, date, amount] = match;
      lines.push(date === undefined ? shownAmount(amount, locale) : `${date} ${shownAmount(amount, locale)}`);
      expected.push({ amount: Number(amount), day: date === undefined ? null : Date.parse(`${date}T00:00:00Z`) / dayMs });
    }
    const shown = lines.join("\n");
    const reading = readFlows(shown, locale);
    const ordered = expected.some((flow) => flow.day !== null) ? [...expected].sort((a, b) => (a.day ?? 0) - (b.day ?? 0)) : expected;
    return reading.problem === null && sameFlows(reading.flows, ordered) ? shown : undefined;
  },
};

export const linkFields: Fields<LinkValues> = {
  mode: choice<Mode>(["compound", "irr"]),
  initial: numberText(),
  monthly: numberText(),
  rate: numberText(),
  kind: choice(rateKinds),
  freq: choice<Frequency>(["12", "4", "1"]),
  years: numberText(),
  inflation: numberText(),
  discount: numberText((text, locale) => {
    const rate = parseNumber(text, locale);
    return rate !== null && rate > -100 ? rate : null;
  }),
  flows: flowsField,
};

export function linkValues(values: LinkValues): Partial<LinkValues> {
  if (values.mode === "irr") return { mode: values.mode, discount: values.discount, flows: values.flows };
  return {
    mode: values.mode,
    initial: values.initial,
    monthly: values.monthly,
    rate: values.rate,
    kind: values.kind,
    freq: values.kind === "nominal" ? values.freq : undefined,
    years: values.years,
    inflation: values.inflation,
  };
}

export function valuesFrom(found: Partial<LinkValues>): LinkValues {
  return { ...start, ...found };
}
