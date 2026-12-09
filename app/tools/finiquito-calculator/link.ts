import { amountField } from "~/components/pay-result";
import { choice, day, type Fields, flag } from "~/lib/link-state";
import { type Exit, exits, vacationBonusPercent, yearEndBonusDays } from "./logic";

export type Form = {
  start: string;
  end: string | null;
  exit: Exit;
  monthly: string;
  bonusDays: string;
  vacationRate: string;
  pendingDays: string;
  unpaidDays: string;
  border: boolean;
  bonusPaid: boolean;
};

export const initial: Form = {
  start: "",
  end: null,
  exit: "resignation",
  monthly: "15000",
  bonusDays: String(yearEndBonusDays),
  vacationRate: String(vacationBonusPercent),
  pendingDays: "",
  unpaidDays: "",
  border: false,
  bonusPaid: false,
};

export type LinkValues = {
  start: string;
  end: string;
  exit: Exit;
  monthly: string;
  bonusdays: string;
  vacationrate: string;
  pending: string;
  unpaid: string;
  border: boolean;
  bonuspaid: boolean;
};

export const linkFields: Fields<LinkValues> = {
  start: day,
  end: day,
  exit: choice(exits),
  monthly: amountField,
  bonusdays: amountField,
  vacationrate: amountField,
  pending: amountField,
  unpaid: amountField,
  border: flag,
  bonuspaid: flag,
};

export function linkValues(form: Form, end: string, shown: { border: boolean; bonusPaid: boolean }): Partial<LinkValues> {
  return {
    start: form.start,
    end,
    exit: form.exit,
    monthly: form.monthly,
    bonusdays: form.bonusDays,
    vacationrate: form.vacationRate,
    pending: form.pendingDays,
    unpaid: form.unpaidDays,
    border: shown.border ? form.border : undefined,
    bonuspaid: shown.bonusPaid ? form.bonusPaid : undefined,
  };
}

export function formFrom(found: Partial<LinkValues>): Form {
  return {
    start: found.start ?? initial.start,
    end: found.end ?? initial.end,
    exit: found.exit ?? initial.exit,
    monthly: found.monthly ?? initial.monthly,
    bonusDays: found.bonusdays ?? initial.bonusDays,
    vacationRate: found.vacationrate ?? initial.vacationRate,
    pendingDays: found.pending ?? initial.pendingDays,
    unpaidDays: found.unpaid ?? initial.unpaidDays,
    border: found.border ?? initial.border,
    bonusPaid: found.bonuspaid ?? initial.bonusPaid,
  };
}
