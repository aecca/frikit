import { amountField } from "~/components/pay-result";
import { choice, day, type Fields, flag } from "~/lib/link-state";
import { type Contract, contracts } from "./logic";

export type Form = {
  start: string;
  end: string | null;
  salary: string;
  dismissed: boolean;
  contract: Contract;
  agreedEnd: string;
  unpaidDays: string;
  vacationTaken: string;
  premiumPaid: boolean;
};

export const initial: Form = {
  start: "",
  end: null,
  salary: "3000000",
  dismissed: false,
  contract: "indefinite",
  agreedEnd: "",
  unpaidDays: "",
  vacationTaken: "",
  premiumPaid: false,
};

export type LinkValues = {
  start: string;
  end: string;
  salary: string;
  dismissed: boolean;
  contract: Contract;
  agreedend: string;
  unpaid: string;
  vacation: string;
  premiumpaid: boolean;
};

export const linkFields: Fields<LinkValues> = {
  start: day,
  end: day,
  salary: amountField,
  dismissed: flag,
  contract: choice(contracts),
  agreedend: day,
  unpaid: amountField,
  vacation: amountField,
  premiumpaid: flag,
};

export function linkValues(form: Form, end: string, shown: { premiumPaid: boolean }): Partial<LinkValues> {
  const fixed = form.dismissed && form.contract === "fixed";
  return {
    start: form.start,
    end,
    salary: form.salary,
    dismissed: form.dismissed,
    contract: form.dismissed ? form.contract : undefined,
    agreedend: fixed ? form.agreedEnd : undefined,
    unpaid: form.unpaidDays,
    vacation: form.vacationTaken,
    premiumpaid: shown.premiumPaid ? form.premiumPaid : undefined,
  };
}

export function formFrom(found: Partial<LinkValues>): Form {
  return {
    start: found.start ?? initial.start,
    end: found.end ?? initial.end,
    salary: found.salary ?? initial.salary,
    dismissed: found.dismissed ?? initial.dismissed,
    contract: found.contract ?? initial.contract,
    agreedEnd: found.agreedend ?? initial.agreedEnd,
    unpaidDays: found.unpaid ?? initial.unpaidDays,
    vacationTaken: found.vacation ?? initial.vacationTaken,
    premiumPaid: found.premiumpaid ?? initial.premiumPaid,
  };
}
