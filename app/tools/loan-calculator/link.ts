import { choice, type Fields, flag, numberText } from "~/lib/link-state";
import { parseNumber } from "~/lib/numbers";
import {
  type AmortizationSystem,
  type BankPreset,
  type BankPresetId,
  bankPresets,
  type GraceMode,
  type PrepayMode,
  type RateKind,
  rateKinds,
} from "./logic";

export function readLoanNumber(text: string, locale: string) {
  return parseNumber(text.trim().replace(/%\s*$/, ""), locale);
}

export type LinkValues = {
  bank: BankPresetId;
  amount: string;
  down: string;
  rate: string;
  kind: RateKind;
  months: string;
  system: AmortizationSystem;
  insurance: string;
  fees: string;
  opening: string;
  vat: string;
  double: boolean;
  grace: GraceMode;
  gracemonths: string;
  prepay: string;
  prepaymonth: string;
  prepaymode: PrepayMode;
  compare: boolean;
  rate2: string;
  insurance2: string;
  opening2: string;
};

const loanNumber = numberText(readLoanNumber);

export const linkFields: Fields<LinkValues> = {
  bank: choice(bankPresets.map((preset) => preset.id)),
  amount: loanNumber,
  down: loanNumber,
  rate: loanNumber,
  kind: choice(rateKinds),
  months: loanNumber,
  system: choice<AmortizationSystem>(["french", "sac"]),
  insurance: loanNumber,
  fees: loanNumber,
  opening: loanNumber,
  vat: loanNumber,
  double: flag,
  grace: choice<GraceMode>(["none", "partial", "total"]),
  gracemonths: loanNumber,
  prepay: loanNumber,
  prepaymonth: loanNumber,
  prepaymode: choice<PrepayMode>(["reduceTerm", "reducePayment"]),
  compare: flag,
  rate2: loanNumber,
  insurance2: loanNumber,
  opening2: loanNumber,
};

export function presetById(id: string | undefined, fallback: BankPreset) {
  return bankPresets.find((preset) => preset.id === id) ?? fallback;
}

export function startingValues(preset: BankPreset): LinkValues {
  return {
    bank: preset.id,
    amount: String(preset.amount),
    down: String(preset.downPaymentPct),
    rate: String(preset.rate),
    kind: preset.kind,
    months: String(preset.months),
    system: preset.system,
    insurance: String(preset.desgravamenPct),
    fees: preset.fixedMonthlyFee > 0 ? String(preset.fixedMonthlyFee) : "",
    opening: preset.openingFeePct > 0 ? String(preset.openingFeePct) : "",
    vat: preset.interestVatPct > 0 ? String(preset.interestVatPct) : "",
    double: preset.doublePayments,
    grace: "none",
    gracemonths: "2",
    prepay: "",
    prepaymonth: "12",
    prepaymode: "reduceTerm",
    compare: false,
    rate2: "16.5",
    insurance2: "0.07",
    opening2: "1",
  };
}

export function valuesFrom(found: Partial<LinkValues>, fallback: BankPreset): LinkValues {
  return { ...startingValues(presetById(found.bank, fallback)), ...found };
}

export function linkValues(values: LinkValues): Partial<LinkValues> {
  const prepaying = values.prepay.trim() !== "";
  return {
    ...values,
    double: presetById(values.bank, bankPresets[0]).country === "PE" ? values.double : undefined,
    gracemonths: values.grace === "none" ? undefined : values.gracemonths,
    prepaymonth: prepaying ? values.prepaymonth : undefined,
    prepaymode: prepaying ? values.prepaymode : undefined,
    rate2: values.compare ? values.rate2 : undefined,
    insurance2: values.compare ? values.insurance2 : undefined,
    opening2: values.compare ? values.opening2 : undefined,
  };
}
