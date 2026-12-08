import { amountField } from "~/components/pay-result";
import { choice, day, type Fields } from "~/lib/link-state";
import { type Notice, notices, type Reason, reasons } from "./logic";

export type Form = {
  start: string;
  end: string | null;
  reason: Reason;
  notice: Notice;
  salary: string;
  variable: string;
  fgts: string;
  expiredDays: string;
  doubleDays: string;
};

export const initial: Form = {
  start: "",
  end: null,
  reason: "dismissal",
  notice: "paid",
  salary: "3000",
  variable: "",
  fgts: "",
  expiredDays: "",
  doubleDays: "",
};

export const noticeReasons: readonly Reason[] = ["dismissal", "agreement", "resignation"];

export function paysFine(reason: Reason) {
  return reason === "dismissal" || reason === "agreement";
}

export type LinkValues = {
  start: string;
  end: string;
  reason: Reason;
  notice: Notice;
  salary: string;
  variable: string;
  fgts: string;
  expired: string;
  double: string;
};

export const linkFields: Fields<LinkValues> = {
  start: day,
  end: day,
  reason: choice(reasons),
  notice: choice(notices),
  salary: amountField,
  variable: amountField,
  fgts: amountField,
  expired: amountField,
  double: amountField,
};

export function linkValues(form: Form, end: string): Partial<LinkValues> {
  return {
    start: form.start,
    end,
    reason: form.reason,
    notice: noticeReasons.includes(form.reason) ? form.notice : undefined,
    salary: form.salary,
    variable: form.variable,
    fgts: paysFine(form.reason) ? form.fgts : undefined,
    expired: form.expiredDays,
    double: form.doubleDays,
  };
}

export function formFrom(found: Partial<LinkValues>): Form {
  return {
    start: found.start ?? initial.start,
    end: found.end ?? initial.end,
    reason: found.reason ?? initial.reason,
    notice: found.notice ?? initial.notice,
    salary: found.salary ?? initial.salary,
    variable: found.variable ?? initial.variable,
    fgts: found.fgts ?? initial.fgts,
    expiredDays: found.expired ?? initial.expiredDays,
    doubleDays: found.double ?? initial.doubleDays,
  };
}
