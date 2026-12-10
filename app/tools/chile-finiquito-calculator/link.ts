import { amountField } from "~/components/pay-result";
import { choice, day, type Fields, flag } from "~/lib/link-state";
import { type Cause, causes } from "./logic";

export type Form = {
  start: string;
  end: string | null;
  cause: Cause;
  unjustified: boolean;
  implausible: boolean;
  noticeGiven: boolean;
  salary: string;
  extras: string;
  unpaidDays: string;
  vacationDays: string;
  southern: boolean;
  uf: string | null;
};

export const initial: Form = {
  start: "",
  end: null,
  cause: "needs",
  unjustified: false,
  implausible: false,
  noticeGiven: false,
  salary: "1000000",
  extras: "",
  unpaidDays: "",
  vacationDays: "",
  southern: false,
  uf: null,
};

export type LinkValues = {
  start: string;
  end: string;
  cause: Cause;
  unjustified: boolean;
  implausible: boolean;
  notice: boolean;
  salary: string;
  extras: string;
  unpaid: string;
  vacation: string;
  south: boolean;
  uf: string;
};

export const linkFields: Fields<LinkValues> = {
  start: day,
  end: day,
  cause: choice(causes),
  unjustified: flag,
  implausible: flag,
  notice: flag,
  salary: amountField,
  extras: amountField,
  unpaid: amountField,
  vacation: amountField,
  south: flag,
  uf: amountField,
};

export function linkValues(form: Form, end: string): Partial<LinkValues> {
  const dismissal = form.cause !== "resignation";
  return {
    start: form.start,
    end,
    cause: form.cause,
    unjustified: dismissal ? form.unjustified : undefined,
    implausible: dismissal && form.cause === "misconduct" && form.unjustified ? form.implausible : undefined,
    notice: form.cause === "needs" ? form.noticeGiven : undefined,
    salary: form.salary,
    extras: form.extras,
    unpaid: form.unpaidDays,
    vacation: form.vacationDays,
    south: form.southern,
    uf: form.uf ?? undefined,
  };
}

export function formFrom(found: Partial<LinkValues>): Form {
  return {
    start: found.start ?? initial.start,
    end: found.end ?? initial.end,
    cause: found.cause ?? initial.cause,
    unjustified: found.unjustified ?? initial.unjustified,
    implausible: found.implausible ?? initial.implausible,
    noticeGiven: found.notice ?? initial.noticeGiven,
    salary: found.salary ?? initial.salary,
    extras: found.extras ?? initial.extras,
    unpaidDays: found.unpaid ?? initial.unpaidDays,
    vacationDays: found.vacation ?? initial.vacationDays,
    southern: found.south ?? initial.southern,
    uf: found.uf ?? initial.uf,
  };
}
