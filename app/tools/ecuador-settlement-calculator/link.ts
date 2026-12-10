import { amountField } from "~/components/pay-result";
import { type Region, regions } from "~/lib/ecuador-labor";
import { choice, day, type Fields, flag } from "~/lib/link-state";
import { type Mode, modes } from "../ecuador-bonus-calculator/logic";
import { type Reason, reasons } from "./logic";

export type Form = {
  start: string;
  end: string | null;
  reason: Reason;
  region: Region;
  mode: Mode;
  salary: string;
  variable: string;
  unusedDays: string;
  fundMonths: string;
  paid: boolean;
};

export const initial: Form = {
  start: "",
  end: null,
  reason: "resignation",
  region: "sierra",
  mode: "monthly",
  salary: "800",
  variable: "",
  unusedDays: "",
  fundMonths: "",
  paid: false,
};

export type LinkValues = {
  start: string;
  end: string;
  reason: Reason;
  region: Region;
  mode: Mode;
  salary: string;
  variable: string;
  unused: string;
  fund: string;
  paid: boolean;
};

export const linkFields: Fields<LinkValues> = {
  start: day,
  end: day,
  reason: choice(reasons),
  region: choice(regions),
  mode: choice(modes),
  salary: amountField,
  variable: amountField,
  unused: amountField,
  fund: amountField,
  paid: flag,
};

export function linkValues(form: Form, end: string, paidAsked: boolean): Partial<LinkValues> {
  return {
    start: form.start,
    end,
    reason: form.reason,
    region: form.region,
    mode: form.mode,
    salary: form.salary,
    variable: form.variable,
    unused: form.unusedDays,
    fund: form.fundMonths,
    paid: paidAsked ? form.paid : undefined,
  };
}

export function formFrom(found: Partial<LinkValues>): Form {
  return {
    start: found.start ?? initial.start,
    end: found.end || initial.end,
    reason: found.reason ?? initial.reason,
    region: found.region ?? initial.region,
    mode: found.mode ?? initial.mode,
    salary: found.salary ?? initial.salary,
    variable: found.variable ?? initial.variable,
    unusedDays: found.unused ?? initial.unusedDays,
    fundMonths: found.fund ?? initial.fundMonths,
    paid: found.paid ?? initial.paid,
  };
}
