import { amountField, readAmount } from "~/components/pay-result";
import { day, type Fields, numberText } from "~/lib/link-state";

export type Form = {
  salary: string;
  variable: string;
  start: string;
  dependents: string;
};

export const initial: Form = {
  salary: "3000",
  variable: "",
  start: "",
  dependents: "",
};

export function readCount(text: string, locale: string) {
  const reading = readAmount(text, locale);
  return reading.value === null || Number.isInteger(reading.value) ? reading : { value: null, invalid: true };
}

export const countField = numberText((text, locale) => readCount(text, locale).value);

export const linkFields: Fields<Form> = {
  salary: amountField,
  variable: amountField,
  start: day,
  dependents: countField,
};

export function formFrom(found: Partial<Form>): Form {
  return { ...initial, ...found };
}
