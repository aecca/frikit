import { amountField } from "~/components/pay-result";
import type { DaysPerWeek } from "~/lib/argentina-labor";
import { choice, day, type Field, type Fields, flag, shortText } from "~/lib/link-state";
import { countries, type Country, minimumPremium, type PayKind, payKinds, perWeekOptions, weeks } from "./logic";

export type ArgentinaForm = { salary: string; week: DaysPerWeek };

export type MexicoForm = { salary: string; rate: string };

export type UruguayForm = { kind: PayKind; salary: string; wage: string; perWeek: number; worked: string; children: string; spouse: boolean };

export type Forms = { AR: ArgentinaForm; MX: MexicoForm; UY: UruguayForm };

export const samples: Forms = {
  AR: { salary: "1000000", week: 5 },
  MX: { salary: "15000", rate: String(minimumPremium) },
  UY: { kind: "monthly", salary: "50000", wage: "2000", perWeek: 5, worked: "", children: "0", spouse: false },
};

export type LinkValues = {
  country: Country;
  start: string;
  year: string;
  kind: PayKind;
  salary: string;
  wage: string;
  week: DaysPerWeek;
  perWeek: number;
  worked: string;
  rate: string;
  children: string;
  spouse: boolean;
};

function wholeChoice<Option extends number>(options: readonly Option[]): Field<Option> {
  return {
    write: (value) => String(value),
    read: (text) => options.find((option) => String(option) === text),
  };
}

export const linkFields: Fields<LinkValues> = {
  country: choice(countries),
  start: day,
  year: shortText(4, (text) => /^\d{4}$/.test(text)),
  kind: choice(payKinds),
  salary: amountField,
  wage: amountField,
  week: wholeChoice(weeks),
  perWeek: wholeChoice(perWeekOptions),
  worked: amountField,
  rate: amountField,
  children: amountField,
  spouse: flag,
};

export function linkValues(country: Country, start: string, year: number, forms: Forms): Partial<LinkValues> {
  const shared = { country, start, year: String(year) };
  if (country === "AR") return { ...shared, ...forms.AR };
  if (country === "MX") return { ...shared, ...forms.MX };
  const { kind, salary, wage, perWeek, worked, children, spouse } = forms.UY;
  const pay = kind === "monthly" ? { salary } : { wage, perWeek, worked };
  return { ...shared, kind, ...pay, children, spouse };
}

export function formsFrom(found: Partial<LinkValues>, country: Country): Forms {
  if (country === "AR") return { ...samples, AR: { salary: found.salary ?? samples.AR.salary, week: found.week ?? samples.AR.week } };
  if (country === "MX") return { ...samples, MX: { salary: found.salary ?? samples.MX.salary, rate: found.rate ?? samples.MX.rate } };
  const sample = samples.UY;
  return {
    ...samples,
    UY: {
      kind: found.kind ?? sample.kind,
      salary: found.salary ?? sample.salary,
      wage: found.wage ?? sample.wage,
      perWeek: found.perWeek ?? sample.perWeek,
      worked: found.worked ?? sample.worked,
      children: found.children ?? sample.children,
      spouse: found.spouse ?? sample.spouse,
    },
  };
}

export function yearFrom(found: Partial<LinkValues>) {
  return found.year === undefined ? null : Number(found.year);
}
