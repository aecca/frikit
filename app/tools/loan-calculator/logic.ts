import type { Lang } from "~/lib/paths";
import { writeXlsx } from "~/lib/xlsx";

export const rateKinds = ["effective", "nominal", "monthly"] as const;

export type RateKind = (typeof rateKinds)[number];

export type Field = "amount" | "rate" | "months" | "fees";

export type LoanInput = { amount: number; rate: number; kind: RateKind; months: number; fees: number };

export type CsvHeaders = Record<"month" | "payment" | "interest" | "principal" | "fees" | "balance" | "total", string>;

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

export type AmortizationSystem = "french" | "sac";
export type GraceMode = "none" | "partial" | "total";
export type PrepayMode = "reduceTerm" | "reducePayment";

export type BankPresetId = "pe_bcp" | "pe_bbva" | "mx_bbva" | "br_itau" | "co_bancolombia" | "cl_chile" | "us_bank";

export type BankPreset = {
  id: BankPresetId;
  country: string;
  product: "personal" | "mortgage";
  label: string;
  costLabel: "TCEA" | "CAT" | "CET" | "CAE" | "APR";
  kind: RateKind;
  rate: number;
  months: number;
  amount: number;
  downPaymentPct: number;
  system: AmortizationSystem;
  desgravamenPct: number; // monthly % on remaining principal balance
  fixedMonthlyFee: number; // property insurance / admin fee
  openingFeePct: number; // upfront % commission (or IOF)
  interestVatPct: number; // VAT on interest + fees (16% in Mexico)
  doublePayments: boolean; // Peru Jul/Dec double installment
};

export const bankPresets: BankPreset[] = [
  {
    id: "pe_bcp",
    country: "PE",
    product: "personal",
    label: "Perú · BCP / Interbank (Personal)",
    costLabel: "TCEA",
    kind: "effective",
    rate: 14.9,
    months: 36,
    amount: 20_000,
    downPaymentPct: 0,
    system: "french",
    desgravamenPct: 0.05,
    fixedMonthlyFee: 0,
    openingFeePct: 0,
    interestVatPct: 0,
    doublePayments: false,
  },
  {
    id: "pe_bbva",
    country: "PE",
    product: "mortgage",
    label: "Perú · BBVA / BCP (Hipotecario)",
    costLabel: "TCEA",
    kind: "effective",
    rate: 8.9,
    months: 240,
    amount: 350_000,
    downPaymentPct: 20,
    system: "french",
    desgravamenPct: 0.045,
    fixedMonthlyFee: 95,
    openingFeePct: 0,
    interestVatPct: 0,
    doublePayments: true,
  },
  {
    id: "mx_bbva",
    country: "MX",
    product: "personal",
    label: "México · BBVA / Santander",
    costLabel: "CAT",
    kind: "nominal",
    rate: 16.5,
    months: 48,
    amount: 150_000,
    downPaymentPct: 0,
    system: "french",
    desgravamenPct: 0.04,
    fixedMonthlyFee: 0,
    openingFeePct: 2.0,
    interestVatPct: 16,
    doublePayments: false,
  },
  {
    id: "br_itau",
    country: "BR",
    product: "mortgage",
    label: "Brasil · Itaú / Caixa (SAC · Price)",
    costLabel: "CET",
    kind: "monthly",
    rate: 0.89,
    months: 240,
    amount: 300_000,
    downPaymentPct: 20,
    system: "sac",
    desgravamenPct: 0.035,
    fixedMonthlyFee: 25,
    openingFeePct: 0.38,
    interestVatPct: 0,
    doublePayments: false,
  },
  {
    id: "co_bancolombia",
    country: "CO",
    product: "personal",
    label: "Colombia · Bancolombia",
    costLabel: "TCEA",
    kind: "effective",
    rate: 15.8,
    months: 60,
    amount: 30_000_000,
    downPaymentPct: 0,
    system: "french",
    desgravamenPct: 0.08,
    fixedMonthlyFee: 0,
    openingFeePct: 0,
    interestVatPct: 0,
    doublePayments: false,
  },
  {
    id: "cl_chile",
    country: "CL",
    product: "personal",
    label: "Chile · Banco de Chile",
    costLabel: "CAE",
    kind: "monthly",
    rate: 1.15,
    months: 48,
    amount: 8_000_000,
    downPaymentPct: 0,
    system: "french",
    desgravamenPct: 0.05,
    fixedMonthlyFee: 0,
    openingFeePct: 0.8,
    interestVatPct: 0,
    doublePayments: false,
  },
  {
    id: "us_bank",
    country: "US",
    product: "mortgage",
    label: "EE.UU. · Mortgage / Auto",
    costLabel: "APR",
    kind: "nominal",
    rate: 6.75,
    months: 360,
    amount: 350_000,
    downPaymentPct: 20,
    system: "french",
    desgravamenPct: 0,
    fixedMonthlyFee: 180,
    openingFeePct: 1.0,
    interestVatPct: 0,
    doublePayments: false,
  },
];

export type BankLoanInput = {
  amount: number; // total asset or loan amount
  downPaymentPct?: number; // 0..95
  rate: number;
  kind: RateKind;
  months: number;
  system?: AmortizationSystem;
  desgravamenPct?: number; // monthly % on remaining balance
  fixedMonthlyFee?: number;
  openingFeePct?: number; // upfront % of financed principal
  interestVatPct?: number; // VAT on interest & fees (e.g. 16% MX)
  doublePayments?: boolean; // double installments on months 7 & 12 of calendar year
  startMonth?: number; // 1..12 (default 1 = Jan)
  graceMonths?: number; // 0..24
  graceMode?: GraceMode;
  prepayAmount?: number; // extra capital payment
  prepayMonth?: number; // 1-based month of prepayment
  prepayMode?: PrepayMode;
};

export type BankRow = {
  month: number;
  payment: number; // total cash out in cents (principal + interest + vat + insurance + fixed + prepay)
  interest: number;
  principal: number;
  insurance: number; // desgravamen + fixed fee
  vat: number;
  prepay: number;
  balance: number;
  isDouble?: boolean;
  isGrace?: boolean;
};

export type BankLoanResult = {
  financedPrincipal: number; // cents
  downPayment: number; // cents
  openingFee: number; // cents
  monthlyRate: number;
  effectiveRate: number;
  tceaRate: number; // real annualized effective cost (TCEA / CAT / CET / CAE)
  regularPayment: number; // first non-grace non-double payment in cents
  doublePayment: number | null; // July/Dec payment if doublePayments enabled
  lastPayment: number;
  totalInterest: number;
  totalInsurance: number;
  totalVat: number;
  totalPaid: number; // includes opening fee + all installments
  actualMonths: number;
  interestSaved: number; // vs baseline without prepayment
  monthsSaved: number;
  rows: BankRow[];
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

/**
 * Solves for monthly IRR `r` where netDisbursed = sum(payments[k-1] / (1+r)^k),
 * then returns annualized effective cost `(1+r)^12 - 1` (TCEA / CAT / CET / CAE).
 */
export function computeTceaAnnual(netDisbursedCents: number, monthlyPaymentsCents: number[]): number {
  if (netDisbursedCents <= 0 || monthlyPaymentsCents.length === 0) return 0;
  const sumOut = monthlyPaymentsCents.reduce((a, b) => a + b, 0);
  if (sumOut <= netDisbursedCents) return 0;

  const npv = (r: number) => {
    let pv = 0;
    const base = 1 + r;
    let factor = base;
    for (let i = 0; i < monthlyPaymentsCents.length; i += 1) {
      pv += monthlyPaymentsCents[i] / factor;
      factor *= base;
    }
    return pv - netDisbursedCents;
  };

  // Bisection on [0, hi] — guaranteed monotonic convergence for positive cash-out flows
  let lo = 0;
  let hi = 0.05;
  while (npv(hi) > 0 && hi < 5) hi *= 2;
  for (let iter = 0; iter < 60; iter += 1) {
    const mid = (lo + hi) / 2;
    if (npv(mid) > 0) lo = mid;
    else hi = mid;
  }
  const monthlyIrr = (lo + hi) / 2;
  return effectiveAnnual(monthlyIrr);
}

function isDoubleMonth(monthIndex: number, startMonth: number): boolean {
  const calMonth = ((startMonth - 1 + monthIndex) % 12) + 1;
  return calMonth === 7 || calMonth === 12;
}

function weightedFrenchBase(principal: number, monthly: number, remainingMonths: number, offsetMonth: number, startMonth: number, doublePayments: boolean): number {
  if (remainingMonths <= 0) return 0;
  if (!doublePayments) return installment(principal, monthly, remainingMonths);
  let pvWeight = 0;
  for (let k = 1; k <= remainingMonths; k += 1) {
    const weight = isDoubleMonth(offsetMonth + k - 1, startMonth) ? 2 : 1;
    pvWeight += weight / Math.pow(1 + monthly, k);
  }
  return pvWeight > 0 ? principal / pvWeight : principal / remainingMonths;
}

function simulateBankSchedule(input: BankLoanInput, includePrepay: boolean): Omit<BankLoanResult, "interestSaved" | "monthsSaved"> {
  const totalAssetCents = roundHalf(input.amount * 100);
  const downPct = Math.max(0, Math.min(95, input.downPaymentPct ?? 0));
  const downPayment = roundHalf((totalAssetCents * downPct) / 100);
  const financedPrincipal = Math.max(100, totalAssetCents - downPayment);
  const openingFee = roundHalf((financedPrincipal * Math.max(0, input.openingFeePct ?? 0)) / 100);
  const monthly = monthlyRate(input.rate, input.kind);
  const desgravamenRate = Math.max(0, input.desgravamenPct ?? 0) / 100;
  const fixedFeeCents = roundHalf(Math.max(0, input.fixedMonthlyFee ?? 0) * 100);
  const vatRate = Math.max(0, input.interestVatPct ?? 0) / 100;
  const system: AmortizationSystem = input.system ?? "french";
  const doublePayments = Boolean(input.doublePayments) && system === "french";
  const startMonth = input.startMonth ?? 1;
  const graceMode: GraceMode = input.graceMode ?? "none";
  const graceMonths = graceMode === "none" ? 0 : Math.min(Math.max(0, Math.floor(input.graceMonths ?? 0)), Math.max(0, input.months - 1));
  const prepayCents = includePrepay ? roundHalf(Math.max(0, input.prepayAmount ?? 0) * 100) : 0;
  const prepayMonth = Math.max(1, Math.floor(input.prepayMonth ?? 12));
  const prepayMode: PrepayMode = input.prepayMode ?? "reduceTerm";

  const rows: BankRow[] = [];
  let balance = financedPrincipal;

  // Step 1: Grace period months
  for (let m = 1; m <= graceMonths; m += 1) {
    const interest = roundHalf(balance * monthly);
    const desgravamen = roundHalf(balance * desgravamenRate);
    const insurance = desgravamen + fixedFeeCents;
    if (graceMode === "total") {
      // Total grace: interest + desgravamen capitalized to principal; payment = 0
      balance += interest + desgravamen;
      rows.push({
        month: m,
        payment: 0,
        interest,
        principal: 0,
        insurance: desgravamen,
        vat: 0,
        prepay: 0,
        balance,
        isGrace: true,
      });
    } else {
      // Partial grace: pays interest + VAT + insurance; balance stays unchanged
      const vat = roundHalf((interest + fixedFeeCents) * vatRate);
      rows.push({
        month: m,
        payment: interest + insurance + vat,
        interest,
        principal: 0,
        insurance,
        vat,
        prepay: 0,
        balance,
        isGrace: true,
      });
    }
  }

  // Step 2: Repayment phase
  const amortMonths = Math.max(1, input.months - graceMonths);
  let baseC =
    system === "french"
      ? weightedFrenchBase(balance, monthly + desgravamenRate, amortMonths, graceMonths, startMonth, doublePayments)
      : 0;
  let sacPrincipal = system === "sac" ? roundHalf(balance / amortMonths) : 0;

  let regularPayment = 0;
  let doublePayment: number | null = null;

  for (let k = 1; k <= amortMonths && balance > 0; k += 1) {
    const m = graceMonths + k;
    const isLast = k === amortMonths;
    const dbl = doublePayments && isDoubleMonth(m - 1, startMonth);
    const interest = roundHalf(balance * monthly);
    const desgravamen = roundHalf(balance * desgravamenRate);
    const insurance = desgravamen + fixedFeeCents;

    let principal: number;
    if (isLast) {
      principal = balance;
    } else if (system === "sac") {
      principal = Math.min(sacPrincipal, balance);
    } else {
      const targetCore = roundHalf(baseC * (dbl ? 2 : 1));
      principal = Math.max(0, Math.min(targetCore - interest - desgravamen, balance));
    }

    balance -= principal;
    let prepay = 0;
    if (prepayCents > 0 && m === prepayMonth && balance > 0) {
      prepay = Math.min(prepayCents, balance);
      balance -= prepay;
      if (prepayMode === "reducePayment" && balance > 0 && amortMonths - k > 0) {
        if (system === "french") {
          baseC = weightedFrenchBase(balance, monthly + desgravamenRate, amortMonths - k, m, startMonth, doublePayments);
        } else {
          sacPrincipal = roundHalf(balance / (amortMonths - k));
        }
      }
    }

    const vat = roundHalf((interest + fixedFeeCents) * vatRate);
    const payment = principal + interest + insurance + vat + prepay;

    if (!dbl && regularPayment === 0) regularPayment = principal + interest + insurance + vat;
    if (dbl && doublePayment === null) doublePayment = principal + interest + insurance + vat;

    rows.push({
      month: m,
      payment,
      interest,
      principal,
      insurance,
      vat,
      prepay,
      balance,
      isDouble: dbl,
    });
  }

  const totalInterest = rows.reduce((s, r) => s + r.interest, 0);
  const totalInsurance = rows.reduce((s, r) => s + r.insurance, 0);
  const totalVat = rows.reduce((s, r) => s + r.vat, 0);
  const totalInstallments = rows.reduce((s, r) => s + r.payment, 0);
  const totalPaid = totalInstallments + openingFee;
  const netDisbursed = Math.max(100, financedPrincipal - openingFee);
  const tceaRate = computeTceaAnnual(
    netDisbursed,
    rows.map((r) => r.payment),
  );

  return {
    financedPrincipal,
    downPayment,
    openingFee,
    monthlyRate: monthly,
    effectiveRate: effectiveAnnual(monthly),
    tceaRate,
    regularPayment: regularPayment || (rows[0]?.payment ?? 0),
    doublePayment,
    lastPayment: rows.at(-1)?.payment ?? 0,
    totalInterest,
    totalInsurance,
    totalVat,
    totalPaid,
    actualMonths: rows.length,
    rows,
  };
}

export function calculateBankLoan(input: BankLoanInput): BankLoanResult {
  const actual = simulateBankSchedule(input, true);
  if (!input.prepayAmount || input.prepayAmount <= 0) {
    return { ...actual, interestSaved: 0, monthsSaved: 0 };
  }
  const baseline = simulateBankSchedule(input, false);
  return {
    ...actual,
    interestSaved: Math.max(0, baseline.totalInterest + baseline.totalInsurance + baseline.totalVat - (actual.totalInterest + actual.totalInsurance + actual.totalVat)),
    monthsSaved: Math.max(0, baseline.actualMonths - actual.actualMonths),
  };
}

export function scheduleCsv(loan: Loan, names: CsvHeaders, decimal: string) {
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

export function bankScheduleXlsx(loan: BankLoanResult, headers: CsvHeaders & { vat: string; prepay: string }): Uint8Array {
  const hasVat = loan.totalVat > 0;
  const hasPrepay = loan.rows.some((r) => r.prepay > 0);
  return writeXlsx([
    {
      name: "Cronograma",
      columns: [
        { header: headers.month, kind: "number", width: 8 },
        { header: headers.payment, kind: "money", width: 15 },
        { header: headers.principal, kind: "money", width: 15 },
        { header: headers.interest, kind: "money", width: 15 },
        { header: headers.fees, kind: "money", width: 16 },
        ...(hasVat ? [{ header: headers.vat, kind: "money" as const, width: 13 }] : []),
        ...(hasPrepay ? [{ header: headers.prepay, kind: "money" as const, width: 14 }] : []),
        { header: headers.balance, kind: "money", width: 16 },
      ],
      rows: loan.rows.map((r) => [
        r.month,
        Number((r.payment / 100).toFixed(2)),
        Number((r.principal / 100).toFixed(2)),
        Number((r.interest / 100).toFixed(2)),
        Number((r.insurance / 100).toFixed(2)),
        ...(hasVat ? [Number((r.vat / 100).toFixed(2))] : []),
        ...(hasPrepay ? [Number((r.prepay / 100).toFixed(2))] : []),
        Number((r.balance / 100).toFixed(2)),
      ]),
    },
  ]);
}

export function bankScheduleCsv(loan: BankLoanResult, names: CsvHeaders, decimal: string) {
  const compat: Loan = {
    monthlyRate: loan.monthlyRate,
    effectiveRate: loan.effectiveRate,
    payment: loan.regularPayment,
    lastPayment: loan.lastPayment,
    interest: loan.totalInterest,
    fees: loan.totalInsurance + loan.totalVat,
    total: loan.totalPaid,
    rows: loan.rows.map((r) => ({
      month: r.month,
      payment: r.payment,
      interest: r.interest,
      principal: r.principal + r.prepay,
      fees: r.insurance + r.vat,
      balance: r.balance,
    })),
  };
  return scheduleCsv(compat, names, decimal);
}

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
