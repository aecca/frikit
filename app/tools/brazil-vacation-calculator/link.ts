import { amountField } from "~/components/pay-result";
import { day, type Fields, flag } from "~/lib/link-state";
import { countField } from "../thirteenth-salary-calculator/link";

export type Form = {
  salary: string;
  variable: string;
  absences: string;
  sold: string;
  advance: boolean;
  dependents: string;
  start: string;
};

export const initial: Form = {
  salary: "3000",
  variable: "",
  absences: "",
  sold: "",
  advance: false,
  dependents: "",
  start: "",
};

export const linkFields: Fields<Form> = {
  salary: amountField,
  variable: amountField,
  absences: countField,
  sold: countField,
  advance: flag,
  dependents: countField,
  start: day,
};

export function formFrom(found: Partial<Form>): Form {
  return { ...initial, ...found };
}
