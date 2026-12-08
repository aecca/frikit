import { amountField } from "~/components/pay-result";
import { choice, day, type Fields, flag } from "~/lib/link-state";
import { type Health, type Regime, regimes } from "~/lib/peru-labor";
import { type Reason, reasons } from "./logic";

export type Form = {
  start: string;
  end: string | null;
  reason: Reason;
  contractEnd: string;
  salary: string;
  family: boolean;
  variable: string;
  regime: Regime;
  health: Health;
  pendingDays: string;
  expiredDays: string;
  paid: boolean;
};

export const initial: Form = {
  start: "",
  end: null,
  reason: "resignation",
  contractEnd: "",
  salary: "2000",
  family: false,
  variable: "",
  regime: "general",
  health: "essalud",
  pendingDays: "",
  expiredDays: "",
  paid: false,
};

export const healths: Health[] = ["essalud", "eps"];

export type LinkValues = {
  start: string;
  end: string;
  reason: Reason;
  contract: string;
  salary: string;
  family: boolean;
  variable: string;
  regime: Regime;
  health: Health;
  pending: string;
  expired: string;
  paid: boolean;
};

export const linkFields: Fields<LinkValues> = {
  start: day,
  end: day,
  reason: choice(reasons),
  contract: day,
  salary: amountField,
  family: flag,
  variable: amountField,
  regime: choice(regimes),
  health: choice(healths),
  pending: amountField,
  expired: amountField,
  paid: flag,
};

export function linkValues(form: Form, end: string, paidAsked: boolean): Partial<LinkValues> {
  const fixedTerm = form.reason === "dismissal" && form.regime === "general";
  return {
    start: form.start,
    end,
    reason: form.reason,
    contract: fixedTerm ? form.contractEnd : undefined,
    salary: form.salary,
    family: form.family,
    variable: form.variable,
    regime: form.regime,
    health: form.regime === "micro" ? undefined : form.health,
    pending: form.pendingDays,
    expired: form.expiredDays,
    paid: paidAsked ? form.paid : undefined,
  };
}

export function formFrom(found: Partial<LinkValues>): Form {
  return {
    start: found.start ?? initial.start,
    end: found.end ?? initial.end,
    reason: found.reason ?? initial.reason,
    contractEnd: found.contract ?? initial.contractEnd,
    salary: found.salary ?? initial.salary,
    family: found.family ?? initial.family,
    variable: found.variable ?? initial.variable,
    regime: found.regime ?? initial.regime,
    health: found.health ?? initial.health,
    pendingDays: found.pending ?? initial.pendingDays,
    expiredDays: found.expired ?? initial.expiredDays,
    paid: found.paid ?? initial.paid,
  };
}
