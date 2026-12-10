import { amountField, readAmount } from "~/components/pay-result";
import { choice, day, type Fields, flag, numberText } from "~/lib/link-state";
import {
  type ArgentinaReason,
  argentina,
  type Country,
  countries,
  type Incidences,
  type PayKind,
  type Special,
  type UruguayReason,
  uruguay,
} from "./logic";

export type ArgentinaForm = {
  reason: ArgentinaReason;
  start: string;
  end: string | null;
  salary: string;
  best: string;
  semester: string;
  cap: string;
  noticeGiven: boolean;
  unregistered: boolean;
  pendingDays: string;
};

export type UruguayForm = {
  reason: UruguayReason;
  start: string;
  end: string | null;
  payKind: PayKind;
  salary: string;
  wage: string;
  daysPerWeek: string;
  variable: string;
  domestic: boolean;
  special: Special;
  incidences: Incidences;
  pendingDays: string;
  children: string;
  spouse: boolean;
  aguinaldoPaid: boolean;
  monthDays: string;
  halfDays: string;
  yearDays: string;
};

export type Forms = { AR: ArgentinaForm; UY: UruguayForm };

export const samples: Forms = {
  AR: {
    reason: "dismissal",
    start: "",
    end: null,
    salary: "1500000",
    best: "",
    semester: "",
    cap: "",
    noticeGiven: false,
    unregistered: false,
    pendingDays: "",
  },
  UY: {
    reason: "dismissal",
    start: "",
    end: null,
    payKind: "monthly",
    salary: "45000",
    wage: "1500",
    daysPerWeek: "6",
    variable: "",
    domestic: false,
    special: "none",
    incidences: "all",
    pendingDays: "",
    children: "",
    spouse: false,
    aguinaldoPaid: false,
    monthDays: "",
    halfDays: "",
    yearDays: "",
  },
};

export type Shown = { registration: boolean; aguinaldo: boolean };

export function readCount(text: string, locale: string) {
  const reading = readAmount(text, locale);
  return reading.value === null || Number.isInteger(reading.value) ? reading : { value: null, invalid: true };
}

const countField = numberText((text, locale) => readCount(text, locale).value);

type Reason = ArgentinaReason | UruguayReason;

const reasons: readonly Reason[] = [...new Set<Reason>([...argentina.reasons, ...uruguay.reasons])];

export type LinkValues = {
  country: Country;
  reason: Reason;
  start: string;
  end: string;
  kind: PayKind;
  salary: string;
  wage: string;
  week: string;
  variable: string;
  best: string;
  semester: string;
  cap: string;
  notice: boolean;
  unregistered: boolean;
  domestic: boolean;
  special: Special;
  incidences: Incidences;
  pending: string;
  children: string;
  spouse: boolean;
  paid: boolean;
  month: string;
  half: string;
  year: string;
};

export const linkFields: Fields<LinkValues> = {
  country: choice(countries),
  reason: choice(reasons),
  start: day,
  end: day,
  kind: choice(uruguay.payKinds),
  salary: amountField,
  wage: amountField,
  week: amountField,
  variable: amountField,
  best: amountField,
  semester: amountField,
  cap: amountField,
  notice: flag,
  unregistered: flag,
  domestic: flag,
  special: choice(uruguay.specials),
  incidences: choice(uruguay.incidenceOptions),
  pending: amountField,
  children: countField,
  spouse: flag,
  paid: flag,
  month: amountField,
  half: amountField,
  year: amountField,
};

function argentinaValues(form: ArgentinaForm, today: string, shown: Shown): Partial<LinkValues> {
  const dismissal = form.reason === "dismissal";
  return {
    country: "AR",
    reason: form.reason,
    start: form.start,
    end: form.end ?? today,
    salary: form.salary,
    best: dismissal ? form.best : undefined,
    semester: form.semester,
    cap: dismissal ? form.cap : undefined,
    notice: dismissal ? form.noticeGiven : undefined,
    unregistered: shown.registration ? form.unregistered : undefined,
    pending: form.pendingDays,
  };
}

function uruguayValues(form: UruguayForm, today: string, shown: Shown): Partial<LinkValues> {
  const dismissal = form.reason === "dismissal";
  const daily = form.payKind === "daily";
  return {
    country: "UY",
    reason: form.reason,
    start: form.start,
    end: form.end ?? today,
    kind: form.payKind,
    salary: daily ? undefined : form.salary,
    wage: daily ? form.wage : undefined,
    week: daily ? form.daysPerWeek : undefined,
    variable: form.variable,
    domestic: dismissal ? form.domestic : undefined,
    special: dismissal ? form.special : undefined,
    incidences: dismissal ? form.incidences : undefined,
    pending: form.pendingDays,
    children: form.children,
    spouse: form.spouse,
    paid: shown.aguinaldo ? form.aguinaldoPaid : undefined,
    month: daily ? form.monthDays : undefined,
    half: daily ? form.halfDays : undefined,
    year: daily ? form.yearDays : undefined,
  };
}

export function linkValues(country: Country, forms: Forms, today: string, shown: Shown): Partial<LinkValues> {
  return country === "AR" ? argentinaValues(forms.AR, today, shown) : uruguayValues(forms.UY, today, shown);
}

function argentinaFrom(found: Partial<LinkValues>): ArgentinaForm {
  const sample = samples.AR;
  return {
    reason: argentina.reasons.find((reason) => reason === found.reason) ?? sample.reason,
    start: found.start ?? sample.start,
    end: found.end ?? sample.end,
    salary: found.salary ?? sample.salary,
    best: found.best ?? sample.best,
    semester: found.semester ?? sample.semester,
    cap: found.cap ?? sample.cap,
    noticeGiven: found.notice ?? sample.noticeGiven,
    unregistered: found.unregistered ?? sample.unregistered,
    pendingDays: found.pending ?? sample.pendingDays,
  };
}

function uruguayFrom(found: Partial<LinkValues>): UruguayForm {
  const sample = samples.UY;
  return {
    reason: uruguay.reasons.find((reason) => reason === found.reason) ?? sample.reason,
    start: found.start ?? sample.start,
    end: found.end ?? sample.end,
    payKind: found.kind ?? sample.payKind,
    salary: found.salary ?? sample.salary,
    wage: found.wage ?? sample.wage,
    daysPerWeek: found.week ?? sample.daysPerWeek,
    variable: found.variable ?? sample.variable,
    domestic: found.domestic ?? sample.domestic,
    special: found.special ?? sample.special,
    incidences: found.incidences ?? sample.incidences,
    pendingDays: found.pending ?? sample.pendingDays,
    children: found.children ?? sample.children,
    spouse: found.spouse ?? sample.spouse,
    aguinaldoPaid: found.paid ?? sample.aguinaldoPaid,
    monthDays: found.month ?? sample.monthDays,
    halfDays: found.half ?? sample.halfDays,
    yearDays: found.year ?? sample.yearDays,
  };
}

export function formsFrom(found: Partial<LinkValues>, country: Country): Forms {
  return country === "AR" ? { ...samples, AR: argentinaFrom(found) } : { ...samples, UY: uruguayFrom(found) };
}
