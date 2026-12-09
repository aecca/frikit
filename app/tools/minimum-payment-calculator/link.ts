import { amountField } from "~/components/pay-result";
import { choice, type Fields } from "~/lib/link-state";
import { comparisonFactor, countries, type Country } from "./logic";

export type Form = { balance: string; rate: string; limit: string; factor: string; fixed: string };

export const samples: Record<Country, Form> = {
  MX: { balance: "20000", rate: "45", limit: "50000", factor: String(comparisonFactor), fixed: "" },
  PE: { balance: "5000", rate: "75", limit: "", factor: String(comparisonFactor), fixed: "" },
};

export type LinkValues = { country: Country } & Form;

export const linkFields: Fields<LinkValues> = {
  country: choice(countries),
  balance: amountField,
  rate: amountField,
  limit: amountField,
  factor: amountField,
  fixed: amountField,
};

export function linkValues(country: Country, form: Form): Partial<LinkValues> {
  const mexico = country === "MX";
  return { country, ...form, limit: mexico ? form.limit : undefined, factor: mexico ? undefined : form.factor };
}

export function formFrom(found: Partial<LinkValues>, country: Country): Form {
  const sample = samples[country];
  return {
    balance: found.balance ?? sample.balance,
    rate: found.rate ?? sample.rate,
    limit: found.limit ?? sample.limit,
    factor: found.factor ?? sample.factor,
    fixed: found.fixed ?? sample.fixed,
  };
}
