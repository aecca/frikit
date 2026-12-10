import { amountField } from "~/components/pay-result";
import { choice, day, type Field, type Fields } from "~/lib/link-state";
import { type Country, countries, defaultPerWeek, legalDays, type PayKind, payKinds, perWeekOptions } from "./logic";

type Shared = { payBy: string | null; salary: string; start: string };

export type ArgentinaForm = Shared & { end: string };

export type MexicoForm = Shared & { days: string };

export type UruguayForm = Shared & { end: string; kind: PayKind; wage: string; perWeek: number; worked: string };

export type Forms = { AR: ArgentinaForm; MX: MexicoForm; UY: UruguayForm };

export const samples: Forms = {
  AR: { payBy: null, salary: "1500000", start: "", end: "" },
  MX: { payBy: null, salary: "15000", days: String(legalDays), start: "" },
  UY: { payBy: null, kind: "monthly", salary: "50000", wage: "2000", perWeek: defaultPerWeek, worked: "", start: "", end: "" },
};

export type LinkValues = {
  country: Country;
  period: string;
  kind: PayKind;
  salary: string;
  wage: string;
  perWeek: number;
  worked: string;
  days: string;
  start: string;
  end: string;
};

function wholeChoice(options: readonly number[]): Field<number> {
  return {
    write: (value) => String(value),
    read: (text) => options.find((option) => String(option) === text),
  };
}

export const linkFields: Fields<LinkValues> = {
  country: choice(countries),
  period: day,
  kind: choice(payKinds),
  salary: amountField,
  wage: amountField,
  perWeek: wholeChoice(perWeekOptions),
  worked: amountField,
  days: amountField,
  start: day,
  end: day,
};

export function linkValues(country: Country, forms: Forms, payBy: string): Partial<LinkValues> {
  const shared = { country, period: payBy };
  if (country === "AR") {
    const { salary, start, end } = forms.AR;
    return { ...shared, salary, start, end };
  }
  if (country === "MX") {
    const { salary, days, start } = forms.MX;
    return { ...shared, salary, days, start };
  }
  const { kind, salary, wage, perWeek, worked, start, end } = forms.UY;
  const pay = kind === "monthly" ? { salary } : { wage, perWeek, worked };
  return { ...shared, kind, ...pay, start, end };
}

export function formsFrom(found: Partial<LinkValues>, country: Country): Forms {
  const shared = (sample: Shared): Shared => ({
    payBy: found.period || sample.payBy,
    salary: found.salary ?? sample.salary,
    start: found.start ?? sample.start,
  });
  if (country === "AR") return { ...samples, AR: { ...shared(samples.AR), end: found.end ?? samples.AR.end } };
  if (country === "MX") return { ...samples, MX: { ...shared(samples.MX), days: found.days ?? samples.MX.days } };
  const sample = samples.UY;
  return {
    ...samples,
    UY: {
      ...shared(sample),
      end: found.end ?? sample.end,
      kind: found.kind ?? sample.kind,
      wage: found.wage ?? sample.wage,
      perWeek: found.perWeek ?? sample.perWeek,
      worked: found.worked ?? sample.worked,
    },
  };
}
