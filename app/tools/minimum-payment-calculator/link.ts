import { amountField } from "~/components/pay-result";
import { choice, type Fields } from "~/lib/link-state";
import { comparisonFactor, countries, type Country, hasTerms, usualTerms } from "./logic";

export type Form = { balance: string; rate: string; limit: string; factor: string; share: string; floor: string; fixed: string };

export const samples: Record<Country, Form> = {
  MX: { balance: "20000", rate: "45", limit: "50000", factor: String(comparisonFactor), share: "", floor: "", fixed: "" },
  PE: { balance: "5000", rate: "75", limit: "", factor: String(comparisonFactor), share: "", floor: "", fixed: "" },
  GB: { balance: "3000", rate: "25", limit: "", factor: "", share: String(usualTerms.GB.share), floor: String(usualTerms.GB.floor), fixed: "" },
  US: { balance: "5000", rate: "22", limit: "", factor: "", share: String(usualTerms.US.share), floor: String(usualTerms.US.floor), fixed: "" },
};

export type LinkValues = { country: Country } & Form;

export const linkFields: Fields<LinkValues> = {
  country: choice(countries),
  balance: amountField,
  rate: amountField,
  limit: amountField,
  factor: amountField,
  share: amountField,
  floor: amountField,
  fixed: amountField,
};

export function linkValues(country: Country, form: Form): Partial<LinkValues> {
  const terms = hasTerms(country);
  return {
    country,
    ...form,
    limit: country === "MX" ? form.limit : undefined,
    factor: country === "PE" ? form.factor : undefined,
    share: terms ? form.share : undefined,
    floor: terms ? form.floor : undefined,
  };
}

export function formFrom(found: Partial<LinkValues>, country: Country): Form {
  const sample = samples[country];
  return {
    balance: found.balance ?? sample.balance,
    rate: found.rate ?? sample.rate,
    limit: found.limit ?? sample.limit,
    factor: found.factor ?? sample.factor,
    share: found.share ?? sample.share,
    floor: found.floor ?? sample.floor,
    fixed: found.fixed ?? sample.fixed,
  };
}
