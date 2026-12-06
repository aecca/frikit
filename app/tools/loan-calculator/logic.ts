import type { Lang } from "~/lib/paths";

export const rateKinds = ["effective", "nominal", "monthly"] as const;

export type RateKind = (typeof rateKinds)[number];

export type Field = "amount" | "rate" | "months" | "fees";

export type LoanInput = { amount: number; rate: number; kind: RateKind; months: number; fees: number };

export type Row = { month: number; payment: number; interest: number; principal: number; fees: number; balance: number };

export type Loan = {
  monthlyRate: number;
  effectiveRate: number;
  payment: number;
  lastPayment: number;
  interest: number;
  fees: number;
  total: number;
  rows: Row[];
};

export const maxAmount = 1e12;
export const maxMonths = 600;
export const maxRate: Record<RateKind, number> = { effective: 1000, nominal: 1000, monthly: 100 };

function roundHalf(value: number) {
  const rounded = Math.round(Number(Math.abs(value).toFixed(6)));
  return value < 0 ? -rounded : rounded;
}

export function monthlyRate(rate: number, kind: RateKind) {
  const fraction = rate / 100;
  if (kind === "effective") return Math.pow(1 + fraction, 1 / 12) - 1;
  if (kind === "nominal") return fraction / 12;
  return fraction;
}

export function effectiveAnnual(monthly: number) {
  return Math.pow(1 + monthly, 12) - 1;
}

export function installment(principal: number, monthly: number, months: number) {
  if (monthly === 0) return principal / months;
  return (principal * monthly) / (1 - Math.pow(1 + monthly, -months));
}

export function problemOf({ amount, rate, kind, months, fees }: LoanInput): Field | null {
  if (!Number.isFinite(amount) || amount <= 0 || amount >= maxAmount) return "amount";
  if (!Number.isFinite(rate) || rate < 0 || rate > maxRate[kind]) return "rate";
  if (!Number.isInteger(months) || months < 1 || months > maxMonths) return "months";
  if (!Number.isFinite(fees) || fees < 0 || fees >= maxAmount) return "fees";
  return null;
}

export function calculateLoan({ amount, rate, kind, months, fees }: LoanInput): Loan {
  const monthly = monthlyRate(rate, kind);
  const principalCents = roundHalf(amount * 100);
  const feeCents = roundHalf(fees * 100);
  const regular = roundHalf(installment(principalCents, monthly, months));
  const rows: Row[] = [];
  let balance = principalCents;
  for (let month = 1; month <= months; month++) {
    const interest = roundHalf(balance * monthly);
    const principal = month === months ? balance : Math.min(regular - interest, balance);
    balance -= principal;
    rows.push({ month, payment: principal + interest + feeCents, interest, principal, fees: feeCents, balance });
  }
  const interest = rows.reduce((sum, row) => sum + row.interest, 0);
  return {
    monthlyRate: monthly,
    effectiveRate: effectiveAnnual(monthly),
    payment: regular + feeCents,
    lastPayment: rows[rows.length - 1].payment,
    interest,
    fees: feeCents * months,
    total: principalCents + interest + feeCents * months,
    rows,
  };
}

export const csvHeaders: Record<Lang, { month: string; payment: string; interest: string; principal: string; fees: string; balance: string; total: string }> = {
  es: {
    month: "Mes",
    payment: "Cuota",
    interest: "Interés",
    principal: "Capital",
    fees: "Seguros y comisiones",
    balance: "Saldo",
    total: "Total",
  },
  pt: {
    month: "Mês",
    payment: "Parcela",
    interest: "Juros",
    principal: "Amortização",
    fees: "Seguros e tarifas",
    balance: "Saldo devedor",
    total: "Total",
  },
  en: {
    month: "Month",
    payment: "Payment",
    interest: "Interest",
    principal: "Principal",
    fees: "Insurance and fees",
    balance: "Balance",
    total: "Total",
  },
};

export function scheduleCsv(loan: Loan, lang: Lang, decimal: string) {
  const names = csvHeaders[lang];
  const separator = decimal === "," ? ";" : ",";
  const withFees = loan.fees > 0;
  const amount = (cents: number) => (cents / 100).toFixed(2).replace(".", decimal);
  const line = (cells: string[]) =>
    cells
      .map((cell) => (cell.includes(separator) || /["\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell))
      .join(separator);
  const row = (first: string, payment: number, interest: number, principal: number, fees: number, balance: string) =>
    line([first, amount(payment), amount(interest), amount(principal), ...(withFees ? [amount(fees)] : []), balance]);
  const sum = (key: "payment" | "interest" | "principal" | "fees") => loan.rows.reduce((total, entry) => total + entry[key], 0);
  return `﻿${[
    line([names.month, names.payment, names.interest, names.principal, ...(withFees ? [names.fees] : []), names.balance]),
    ...loan.rows.map((entry) =>
      row(String(entry.month), entry.payment, entry.interest, entry.principal, entry.fees, amount(entry.balance)),
    ),
    row(names.total, sum("payment"), sum("interest"), sum("principal"), sum("fees"), ""),
  ].join("\r\n")}\r\n`;
}

export const csvNames: Record<Lang, string> = {
  es: "tabla-de-pagos.csv",
  pt: "tabela-de-pagamentos.csv",
  en: "payment-schedule.csv",
};

const regionKinds: Record<string, RateKind> = {
  AR: "nominal",
  MX: "nominal",
  ES: "nominal",
  PT: "nominal",
  US: "nominal",
  BR: "monthly",
  CL: "monthly",
};

const fallbackKinds: Record<Lang, RateKind> = { es: "effective", pt: "monthly", en: "nominal" };

function regionOf(tag: string) {
  try {
    return new Intl.Locale(tag).region;
  } catch {
    return undefined;
  }
}

export function rateKindFromLanguages(languages: readonly string[], lang: Lang): RateKind {
  for (const tag of languages) {
    const region = regionOf(tag);
    if (region && region !== "419") return regionKinds[region] ?? "effective";
  }
  return fallbackKinds[lang];
}
