import { amountField } from "~/components/pay-result";
import { type Bonus, bonuses, type Region, regions } from "~/lib/ecuador-labor";
import { choice, day, type Fields } from "~/lib/link-state";
import { type Mode, modes } from "./logic";

export type Form = {
  bonus: Bonus;
  region: Region;
  payBy: string | null;
  mode: Mode;
  pay: string;
  start: string;
  end: string;
};

export const initial: Form = {
  bonus: "thirteenth",
  region: "sierra",
  payBy: null,
  mode: "accumulated",
  pay: "800",
  start: "",
  end: "",
};

export type LinkValues = {
  bonus: Bonus;
  region: Region;
  period: string;
  mode: Mode;
  pay: string;
  start: string;
  end: string;
};

export const linkFields: Fields<LinkValues> = {
  bonus: choice(bonuses),
  region: choice(regions),
  period: day,
  mode: choice(modes),
  pay: amountField,
  start: day,
  end: day,
};

export function linkValues(form: Form, payBy: string): Partial<LinkValues> {
  return {
    bonus: form.bonus,
    region: form.bonus === "fourteenth" ? form.region : undefined,
    period: payBy,
    mode: form.mode,
    pay: form.bonus === "thirteenth" ? form.pay : undefined,
    start: form.start,
    end: form.end,
  };
}

export function formFrom(found: Partial<LinkValues>): Form {
  return {
    bonus: found.bonus ?? initial.bonus,
    region: found.region ?? initial.region,
    payBy: found.period || initial.payBy,
    mode: found.mode ?? initial.mode,
    pay: found.pay ?? initial.pay,
    start: found.start ?? initial.start,
    end: found.end ?? initial.end,
  };
}
