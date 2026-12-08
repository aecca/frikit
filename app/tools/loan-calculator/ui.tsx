import { cn } from "cn";
import { type ComponentProps, useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { ChevronRightIcon, DownloadIcon, FileSpreadsheetIcon, ScaleIcon } from "~/components/icons";
import { LinkButton } from "~/components/link-button";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { useLanguagesValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { useLinkState } from "~/lib/link-state";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { linkFields, linkValues, presetById, readLoanNumber, startingValues, valuesFrom } from "./link";
import {
  type AmortizationSystem,
  type BankLoanResult,
  type BankPreset,
  bankPresets,
  bankScheduleCsv,
  bankScheduleXlsx,
  calculateBankLoan,
  type CsvHeaders,
  type Field,
  type GraceMode,
  maxMonths,
  maxRate,
  type PrepayMode,
  problemOf,
  type RateKind,
  rateKindFromLanguages,
  rateKinds,
} from "./logic";

export type Texts = {
  amount: string;
  rate: string;
  kind: string;
  kinds: Record<RateKind, string>;
  months: string;
  monthsUnit: string;
  fees: string;
  optional: string;
  payment: string;
  includesFees: (fees: string) => string;
  interest: string;
  feesTotal: string;
  total: string;
  rates: (monthly: string, effective: string) => string;
  last: (amount: string) => string;
  schedule: string;
  download: string;
  problems: Record<Field, (max: string) => string>;
  bankPresetLabel: string;
  downPaymentLabel: string;
  financedLabel: string;
  systemLabel: string;
  systems: Record<AmortizationSystem, string>;
  installmentTypeLabel: string;
  installmentSimple: string;
  installmentDouble: string;
  advancedLabel: string;
  desgravamenLabel: string;
  openingFeeLabel: string;
  interestVatLabel: string;
  doublePaymentsLabel: string;
  doublePaymentBadge: (amount: string) => string;
  graceLabel: string;
  graceModes: Record<GraceMode, string>;
  prepayLabel: string;
  prepayMonthLabel: string;
  prepayModes: Record<PrepayMode, string>;
  prepaySavings: (savedMoney: string, monthsSaved: number) => string;
  compareToggle: string;
  compareTitle: string;
  offerA: string;
  offerB: string;
  cheaperBy: (winner: string, amount: string) => string;
  principalLabel: string;
  vatLabel: string;
  prepayCol: string;
  downloadXlsx: string;
};

function defaultPresetFor(lang: Lang): BankPreset {
  if (lang === "pt") return bankPresets.find((p) => p.id === "br_itau")!;
  if (lang === "en") return bankPresets.find((p) => p.id === "us_bank")!;
  return bankPresets[0];
}

function AffixNumberField({
  suffix,
  className,
  ...props
}: ComponentProps<typeof NumberField> & { suffix?: string }) {
  if (!suffix) return <NumberField {...props} className={cn("w-full text-left", className)} />;
  const padClass = suffix.length >= 5 ? "pr-16" : suffix.length >= 3 ? "pr-14" : "pr-8";
  return (
    <div className="relative">
      <NumberField {...props} className={cn("w-full text-left", padClass, className)} />
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground select-none"
      >
        {suffix}
      </span>
    </div>
  );
}

function ScheduleTable({
  loan,
  headers,
  vatLabel,
  prepayLabel,
  money,
  labelId,
}: {
  loan: BankLoanResult;
  headers: CsvHeaders;
  vatLabel: string;
  prepayLabel: string;
  money: (cents: number) => string;
  labelId: string;
}) {
  const withFees = loan.totalInsurance > 0;
  const withVat = loan.totalVat > 0;
  const withPrepay = loan.rows.some((r) => r.prepay > 0);
  return (
    <div tabIndex={0} role="region" aria-labelledby={labelId} className="max-h-[30rem] overflow-auto rounded-xl border bg-card">
      <table className="w-full text-sm tabular-nums">
        <thead className="sticky top-0 z-10 bg-card text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">
          <tr>
            <th scope="col" className="px-3 py-2.5 text-left font-medium sm:px-4">
              {headers.month}
            </th>
            {[
              headers.payment,
              headers.principal,
              headers.interest,
              ...(withFees ? [headers.fees] : []),
              ...(withVat ? [vatLabel] : []),
              ...(withPrepay ? [prepayLabel] : []),
              headers.balance,
            ].map((name) => (
              <th key={name} scope="col" className="px-3 py-2.5 text-right font-medium whitespace-nowrap sm:px-4">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {loan.rows.map((row) => (
            <tr
              key={row.month}
              className={cn(
                row.isDouble && "bg-muted/50 font-medium",
                row.isGrace && "bg-muted/25 text-muted-foreground",
              )}
            >
              <td className="px-3 py-2 text-muted-foreground sm:px-4">
                {row.month}
                {row.isDouble && <span className="ml-1.5 text-xs font-medium text-foreground">×2</span>}
              </td>
              <td className="px-3 py-2 text-right font-medium sm:px-4">{money(row.payment)}</td>
              <td className="px-3 py-2 text-right sm:px-4">{money(row.principal)}</td>
              <td className="px-3 py-2 text-right sm:px-4">{money(row.interest)}</td>
              {withFees && <td className="px-3 py-2 text-right sm:px-4">{money(row.insurance)}</td>}
              {withVat && <td className="px-3 py-2 text-right sm:px-4">{money(row.vat)}</td>}
              {withPrepay && <td className="px-3 py-2 text-right sm:px-4">{row.prepay > 0 ? money(row.prepay) : "—"}</td>}
              <td className="px-3 py-2 text-right sm:px-4">{money(row.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function LoanCalculator({ lang }: { lang: Lang }) {
  const { ui: t, csvHeaders: headers, csvName } = useMessages().tools["loan-calculator"];
  const id = useId();
  const locale = useNumberLocale(lang);
  const detectedKind = useLanguagesValue((languages) => rateKindFromLanguages(languages, lang), rateKindFromLanguages([], lang));
  const initialPreset = defaultPresetFor(lang);

  const [presetId, setPresetId] = useState<string>(initialPreset.id);
  const activePreset = bankPresets.find((p) => p.id === presetId) ?? initialPreset;

  const [costLabel, setCostLabel] = useState<BankPreset["costLabel"]>(initialPreset.costLabel);
  const [chosenKind, setChosenKind] = useState<RateKind | null>(initialPreset.kind);
  const [amountText, setAmountText] = useState<string>(() => formatNumber(initialPreset.amount, locale, 0));
  const [downPctText, setDownPctText] = useState<string>(String(initialPreset.downPaymentPct));
  const [rateText, setRateText] = useState<string>(String(initialPreset.rate));
  const [monthsText, setMonthsText] = useState<string>(String(initialPreset.months));
  const [system, setSystem] = useState<AmortizationSystem>(initialPreset.system);
  const [desgravamenText, setDesgravamenText] = useState<string>(String(initialPreset.desgravamenPct));
  const [feesText, setFeesText] = useState<string>(initialPreset.fixedMonthlyFee > 0 ? String(initialPreset.fixedMonthlyFee) : "");
  const [openingPctText, setOpeningPctText] = useState<string>(initialPreset.openingFeePct > 0 ? String(initialPreset.openingFeePct) : "");
  const [vatPctText, setVatPctText] = useState<string>(initialPreset.interestVatPct > 0 ? String(initialPreset.interestVatPct) : "");
  const [doublePayments, setDoublePayments] = useState<boolean>(initialPreset.doublePayments);
  const [graceMode, setGraceMode] = useState<GraceMode>("none");
  const [graceMonthsText, setGraceMonthsText] = useState("2");
  const [prepayText, setPrepayText] = useState("");
  const [prepayMonthText, setPrepayMonthText] = useState("12");
  const [prepayMode, setPrepayMode] = useState<PrepayMode>("reduceTerm");

  const [comparing, setComparing] = useState(false);
  const [rateBText, setRateBText] = useState("16.5");
  const [desgBText, setDesgBText] = useState("0.07");
  const [openingBText, setOpeningBText] = useState("1");

  function applyPreset(preset: BankPreset) {
    setPresetId(preset.id);
    setCostLabel(preset.costLabel);
    setChosenKind(preset.kind);
    setAmountText(formatNumber(preset.amount, locale, 0));
    setDownPctText(String(preset.downPaymentPct));
    setRateText(String(preset.rate));
    setMonthsText(String(preset.months));
    setSystem(preset.system);
    setDesgravamenText(String(preset.desgravamenPct));
    setFeesText(preset.fixedMonthlyFee > 0 ? String(preset.fixedMonthlyFee) : "");
    setOpeningPctText(preset.openingFeePct > 0 ? String(preset.openingFeePct) : "");
    setVatPctText(preset.interestVatPct > 0 ? String(preset.interestVatPct) : "");
    setDoublePayments(preset.doublePayments);
  }

  const kind = chosenKind ?? detectedKind;
  const amounts = useMemo(() => new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), [locale]);
  const show = (value: number, digits = 2) => formatNumber(value, locale, digits);
  const money = (cents: number) => amounts.format(cents / 100);
  const readNum = (text: string, fallback = 0) => {
    if (!text.trim()) return fallback;
    return readLoanNumber(text, locale) ?? Number.NaN;
  };
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues({
      bank: activePreset.id,
      amount: amountText,
      down: downPctText,
      rate: rateText,
      kind,
      months: monthsText,
      system,
      insurance: desgravamenText,
      fees: feesText,
      opening: openingPctText,
      vat: vatPctText,
      double: doublePayments,
      grace: graceMode,
      gracemonths: graceMonthsText,
      prepay: prepayText,
      prepaymonth: prepayMonthText,
      prepaymode: prepayMode,
      compare: comparing,
      rate2: rateBText,
      insurance2: desgBText,
      opening2: openingBText,
    }),
    defaults: linkValues(startingValues(initialPreset)),
    apply: (found) => {
      const next = valuesFrom(found, initialPreset);
      const preset = presetById(next.bank, initialPreset);
      setPresetId(preset.id);
      setCostLabel(preset.costLabel);
      setChosenKind(next.kind);
      setAmountText(next.amount);
      setDownPctText(next.down);
      setRateText(next.rate);
      setMonthsText(next.months);
      setSystem(next.system);
      setDesgravamenText(next.insurance);
      setFeesText(next.fees);
      setOpeningPctText(next.opening);
      setVatPctText(next.vat);
      setDoublePayments(next.double);
      setGraceMode(next.grace);
      setGraceMonthsText(next.gracemonths);
      setPrepayText(next.prepay);
      setPrepayMonthText(next.prepaymonth);
      setPrepayMode(next.prepaymode);
      setComparing(next.compare);
      setRateBText(next.rate2);
      setDesgBText(next.insurance2);
      setOpeningBText(next.opening2);
    },
  });

  const baseInput = {
    amount: readNum(amountText, Number.NaN),
    rate: readNum(rateText, Number.NaN),
    kind,
    months: readNum(monthsText, Number.NaN),
    fees: readNum(feesText, 0),
  };
  const problem = problemOf(baseInput);
  const bankInput = {
    amount: baseInput.amount,
    downPaymentPct: Math.max(0, Math.min(95, readNum(downPctText, 0) || 0)),
    rate: baseInput.rate,
    kind,
    months: baseInput.months,
    system,
    desgravamenPct: Math.max(0, readNum(desgravamenText, 0) || 0),
    fixedMonthlyFee: Math.max(0, baseInput.fees || 0),
    openingFeePct: Math.max(0, readNum(openingPctText, 0) || 0),
    interestVatPct: Math.max(0, readNum(vatPctText, 0) || 0),
    doublePayments: activePreset.country === "PE" ? doublePayments : false,
    graceMode,
    graceMonths: graceMode === "none" ? 0 : Math.max(0, Math.min(24, Math.floor(readNum(graceMonthsText, 0) || 0))),
    prepayAmount: Math.max(0, readNum(prepayText, 0) || 0),
    prepayMonth: Math.max(1, Math.floor(readNum(prepayMonthText, 12) || 12)),
    prepayMode,
  };

  const loan = useMemo(() => (problem ? null : calculateBankLoan(bankInput)), [problem, JSON.stringify(bankInput)]);

  const loanB = useMemo(() => {
    if (!comparing || problem) return null;
    const rateB = readNum(rateBText, baseInput.rate);
    if (!Number.isFinite(rateB) || rateB < 0) return null;
    return calculateBankLoan({
      ...bankInput,
      rate: rateB,
      desgravamenPct: Math.max(0, readNum(desgBText, 0) || 0),
      openingFeePct: Math.max(0, readNum(openingBText, 0) || 0),
    });
  }, [comparing, problem, rateBText, desgBText, openingBText, JSON.stringify(bankInput)]);

  const problemText = problem
    ? t.problems[problem](problem === "months" ? show(maxMonths) : show(maxRate[kind]))
    : null;
  const invalid = (field: Field) => (problem === field ? { "aria-invalid": true, "aria-describedby": `${id}-problem` } : {});
  const kindItems = rateKinds.map((value) => ({ value, label: t.kinds[value] }));
  const presetItems = bankPresets.map((p) => ({ value: p.id, label: p.label }));

  const quickTerms =
    activePreset.product === "mortgage"
      ? [
          { months: 60, label: lang === "en" ? "5 yr" : "5 años" },
          { months: 120, label: lang === "en" ? "10 yr" : "10 años" },
          { months: 180, label: lang === "en" ? "15 yr" : "15 años" },
          { months: 240, label: lang === "en" ? "20 yr" : "20 años" },
          { months: 300, label: lang === "en" ? "25 yr" : "25 años" },
        ]
      : [
          { months: 12, label: "12 m" },
          { months: 24, label: "24 m" },
          { months: 36, label: "36 m" },
          { months: 48, label: "48 m" },
          { months: 60, label: "60 m" },
        ];

  const activeExtrasCount = [
    bankInput.desgravamenPct > 0,
    bankInput.fixedMonthlyFee > 0,
    bankInput.openingFeePct > 0,
    bankInput.interestVatPct > 0,
    bankInput.graceMonths > 0,
    bankInput.prepayAmount > 0,
  ].filter(Boolean).length;

  function downloadCsv() {
    if (!loan) return;
    const decimal = amounts.formatToParts(1.5).find((part) => part.type === "decimal")?.value ?? ".";
    saveBlob(new Blob([bankScheduleCsv(loan, headers, decimal)], { type: "text/csv;charset=utf-8" }), csvName);
  }

  function downloadXlsx() {
    if (!loan) return;
    const bytes = bankScheduleXlsx(loan, { ...headers, vat: t.vatLabel, prepay: t.prepayCol });
    saveBlob(
      new Blob([bytes.slice()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      "cronograma-prestamo.xlsx",
    );
  }

  const composition = loan
    ? (() => {
        const total = Math.max(1, loan.totalPaid);
        const pPct = (loan.financedPrincipal / total) * 100;
        const iPct = (loan.totalInterest / total) * 100;
        const fPct = Math.max(0, 100 - pPct - iPct);
        return { pPct, iPct, fPct };
      })()
    : null;

  return (
    <div className="grid gap-10">
      <div className="grid gap-10 md:grid-cols-2 md:gap-12">
        {/* Left: Bank-Authentic, Pixel-Aligned Controls */}
        <div className="grid content-start gap-5">
          {/* Row 1: Bank Reference */}
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-preset`}>{t.bankPresetLabel}</Label>
            <Select
              items={presetItems}
              value={presetId}
              onValueChange={(next) => {
                const found = bankPresets.find((p) => p.id === next);
                if (found) applyPreset(found);
              }}
            >
              <SelectTrigger id={`${id}-preset`} className="w-full [contain:inline-size]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {presetItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Row 2: Amount + Down Payment (strictly 1-line labels, flush right edge) */}
          <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-amount`}>{t.amount}</Label>
              <AffixNumberField id={`${id}-amount`} value={amountText} onChange={setAmountText} {...invalid("amount")} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-down`} className="truncate">
                {t.downPaymentLabel}
              </Label>
              <AffixNumberField id={`${id}-down`} value={downPctText} onChange={setDownPctText} suffix="%" />
            </div>
          </div>

          {/* Row 3: Interest Rate + Rate Type (flush left & right) */}
          <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-rate`} className="truncate">
                {t.rate}
              </Label>
              <AffixNumberField id={`${id}-rate`} value={rateText} onChange={setRateText} suffix="%" {...invalid("rate")} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-kind`} className="truncate">
                {t.kind}
              </Label>
              <Select items={kindItems} value={kind} onValueChange={(next) => next && setChosenKind(next)}>
                <SelectTrigger id={`${id}-kind`} aria-label={t.kind} className="w-full [contain:inline-size]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {kindItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Row 4: Term + Quick-Pick Bank Presets (flush full width) */}
          <div className="grid gap-2">
            <Label htmlFor={`${id}-months`}>{t.months}</Label>
            <AffixNumberField
              id={`${id}-months`}
              inputMode="numeric"
              value={monthsText}
              onChange={setMonthsText}
              suffix={t.monthsUnit}
              {...invalid("months")}
            />
            <div className="grid grid-cols-5 gap-1.5">
              {quickTerms.map((term) => {
                const selected = Number(monthsText) === term.months;
                return (
                  <button
                    key={term.months}
                    type="button"
                    onClick={() => setMonthsText(String(term.months))}
                    className={cn(
                      "h-7 rounded-md border text-xs tabular-nums transition-colors",
                      selected
                        ? "border-foreground/30 bg-card font-medium text-foreground shadow-2xs"
                        : "border-transparent bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {term.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 5: Country-Authentic Schedule Toggle (100% flush width) */}
          {activePreset.country === "PE" && (
            <div className="grid gap-1.5">
              <Label>{t.installmentTypeLabel}</Label>
              <SegmentedControl
                aria-label={t.installmentTypeLabel}
                value={doublePayments ? "double" : "simple"}
                onValueChange={(v) => setDoublePayments(v === "double")}
                className="w-full"
                options={[
                  { value: "simple", label: t.installmentSimple },
                  { value: "double", label: t.installmentDouble },
                ]}
              />
            </div>
          )}

          {activePreset.country === "BR" && (
            <div className="grid gap-1.5">
              <Label>{t.systemLabel}</Label>
              <SegmentedControl
                aria-label={t.systemLabel}
                value={system}
                onValueChange={setSystem}
                className="w-full"
                options={[
                  { value: "sac", label: t.systems.sac },
                  { value: "french", label: t.systems.french },
                ]}
              />
            </div>
          )}

          {/* Row 6: Progressive Disclosure for Insurance, Grace & Prepayment (strictly 1-line summary) */}
          <details className="group border-t pt-4">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-foreground/90 select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
              <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-90" />
              <span className="truncate">{t.advancedLabel}</span>
              {activeExtrasCount > 0 && (
                <span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground tabular-nums">
                  {bankInput.desgravamenPct > 0 ? `${show(bankInput.desgravamenPct)}%` : `${activeExtrasCount}`}
                </span>
              )}
            </summary>

            <div className="mt-4 grid gap-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-desg`} className="truncate text-xs font-normal text-muted-foreground">
                    {t.desgravamenLabel}
                  </Label>
                  <AffixNumberField id={`${id}-desg`} value={desgravamenText} onChange={setDesgravamenText} placeholder="0.05" suffix="%/mes" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-fees`} className="truncate text-xs font-normal text-muted-foreground">
                    {t.fees}
                  </Label>
                  <AffixNumberField id={`${id}-fees`} value={feesText} onChange={setFeesText} placeholder={show(0)} {...invalid("fees")} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-open`} className="truncate text-xs font-normal text-muted-foreground">
                    {t.openingFeeLabel}
                  </Label>
                  <AffixNumberField id={`${id}-open`} value={openingPctText} onChange={setOpeningPctText} placeholder="0" suffix="%" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-vat`} className="truncate text-xs font-normal text-muted-foreground">
                    {t.interestVatLabel}
                  </Label>
                  <AffixNumberField id={`${id}-vat`} value={vatPctText} onChange={setVatPctText} placeholder="0" suffix="%" />
                </div>
              </div>

              <div className="grid gap-2 border-t pt-4">
                <Label className="text-xs font-normal text-muted-foreground">{t.graceLabel}</Label>
                <SegmentedControl
                  aria-label={t.graceLabel}
                  value={graceMode}
                  onValueChange={setGraceMode}
                  className="w-full"
                  options={[
                    { value: "none", label: t.graceModes.none },
                    { value: "partial", label: t.graceModes.partial },
                    { value: "total", label: t.graceModes.total },
                  ]}
                />
                {graceMode !== "none" && (
                  <AffixNumberField inputMode="numeric" value={graceMonthsText} onChange={setGraceMonthsText} suffix={t.monthsUnit} />
                )}
              </div>

              <div className="grid gap-2.5 border-t pt-4">
                <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor={`${id}-prepay`} className="truncate text-xs font-normal text-muted-foreground">
                      {t.prepayLabel}
                    </Label>
                    <AffixNumberField id={`${id}-prepay`} value={prepayText} onChange={setPrepayText} placeholder={show(0)} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor={`${id}-pmonth`} className="truncate text-xs font-normal text-muted-foreground">
                      {t.prepayMonthLabel}
                    </Label>
                    <AffixNumberField id={`${id}-pmonth`} inputMode="numeric" value={prepayMonthText} onChange={setPrepayMonthText} />
                  </div>
                </div>
                <SegmentedControl
                  aria-label={t.prepayLabel}
                  value={prepayMode}
                  onValueChange={setPrepayMode}
                  className="w-full"
                  options={[
                    { value: "reduceTerm", label: t.prepayModes.reduceTerm },
                    { value: "reducePayment", label: t.prepayModes.reducePayment },
                  ]}
                />
              </div>
            </div>
          </details>
        </div>

        {/* Right: Single Calm Summary Card */}
        <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
          <div className="grid gap-1">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
              <div className="grid min-w-0 gap-1">
                <span className="text-sm text-muted-foreground">{t.payment}</span>
                <output
                  htmlFor={`${id}-amount ${id}-rate ${id}-months ${id}-fees`}
                  aria-live="polite"
                  className="text-4xl font-semibold tracking-tight break-all tabular-nums"
                >
                  {loan ? money(loan.regularPayment) : <span className="text-muted-foreground/60">—</span>}
                </output>
              </div>
              <div className="flex flex-wrap gap-2">
                <CopyButton value={loan ? money(loan.regularPayment) : ""} />
                <LinkButton link={link} />
              </div>
            </div>
            {problemText && (
              <p id={`${id}-problem`} className="mt-1 text-sm text-pretty text-destructive">
                {problemText}
              </p>
            )}
            {loan?.doublePayment && (
              <p className="text-sm text-muted-foreground tabular-nums">
                {t.doublePaymentBadge(money(loan.doublePayment))}
              </p>
            )}
          </div>

          {loan && (
            <>
              {composition && (
                <div className="grid gap-1.5">
                  <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
                    <rect x="0" y="0" width={composition.pPct} height="4" fill="var(--chart-1)" />
                    <rect x={composition.pPct} y="0" width={composition.iPct} height="4" fill="var(--brand)" />
                    <rect x={composition.pPct + composition.iPct} y="0" width={composition.fPct} height="4" fill="var(--muted-foreground)" fillOpacity="0.45" />
                  </svg>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
                    {(() => {
                      const pPct = Math.round(composition.pPct);
                      const fPct = composition.fPct >= 0.5 ? Math.max(1, Math.round(composition.fPct)) : 0;
                      const iPct = Math.max(0, 100 - pPct - fPct);
                      return (
                        <>
                          <span>{t.principalLabel} {pPct}%</span>
                          <span>{t.interest} {iPct}%</span>
                          {fPct > 0 && <span>{t.feesTotal} {fPct}%</span>}
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}

              <dl className="grid gap-2.5 border-t pt-4 text-sm">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">{t.financedLabel}</dt>
                  <dd className="font-medium tabular-nums">{money(loan.financedPrincipal)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">{t.interest}</dt>
                  <dd className="font-medium tabular-nums">{money(loan.totalInterest)}</dd>
                </div>
                {(loan.totalInsurance > 0 || loan.openingFee > 0) && (
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-muted-foreground">{t.feesTotal}</dt>
                    <dd className="font-medium tabular-nums">{money(loan.totalInsurance + loan.openingFee)}</dd>
                  </div>
                )}
                {loan.totalVat > 0 && (
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-muted-foreground">{t.vatLabel}</dt>
                    <dd className="font-medium tabular-nums">{money(loan.totalVat)}</dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-4 border-t pt-2.5 font-semibold">
                  <dt>{t.total}</dt>
                  <dd className="tabular-nums">{money(loan.totalPaid)}</dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs text-muted-foreground tabular-nums">
                <span>
                  TEA <strong className="font-medium text-foreground">{show(loan.effectiveRate * 100)}%</strong> · {costLabel}{" "}
                  <strong className="font-medium text-foreground">{show(loan.tceaRate * 100)}%</strong>
                </span>
                <Button variant="ghost" size="sm" onClick={() => setComparing((v) => !v)} className="-mr-2 h-7 px-2 text-xs">
                  <ScaleIcon className="size-3.5" />
                  {t.compareToggle}
                </Button>
              </div>

              {loan.interestSaved > 0 && (
                <p className="text-xs font-medium text-success">
                  {t.prepaySavings(money(loan.interestSaved), loan.monthsSaved)}
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {/* Side-by-side Offer Comparator */}
      {comparing && loan && (
        <section className="grid gap-5 rounded-xl border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight">{t.compareTitle}</h2>
            {loanB && loan.totalPaid !== loanB.totalPaid && (
              <p className="text-sm font-medium text-success tabular-nums">
                {t.cheaperBy(loan.totalPaid < loanB.totalPaid ? t.offerA : t.offerB, money(Math.abs(loan.totalPaid - loanB.totalPaid)))}
              </p>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="grid gap-1.5">
              <Label className="text-xs font-normal text-muted-foreground">{t.offerB} · {t.rate}</Label>
              <AffixNumberField value={rateBText} onChange={setRateBText} suffix="%" />
            </div>
            <div className="grid gap-1.5">
              <Label className="text-xs font-normal text-muted-foreground">{t.offerB} · {t.desgravamenLabel}</Label>
              <AffixNumberField value={desgBText} onChange={setDesgBText} suffix="%" />
            </div>
            <div className="grid gap-1.5">
              <Label className="text-xs font-normal text-muted-foreground">{t.offerB} · {t.openingFeeLabel}</Label>
              <AffixNumberField value={openingBText} onChange={setOpeningBText} suffix="%" />
            </div>
          </div>
          {loanB && (
            <div className="overflow-auto rounded-lg border">
              <table className="w-full text-sm tabular-nums">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2 text-left font-medium" />
                    <th className="px-3.5 py-2 text-right font-medium">{t.offerA}</th>
                    <th className="px-3.5 py-2 text-right font-medium">{t.offerB}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  <tr>
                    <td className="px-3.5 py-2 text-muted-foreground">{t.payment}</td>
                    <td className="px-3.5 py-2 text-right font-medium">{money(loan.regularPayment)}</td>
                    <td className="px-3.5 py-2 text-right font-medium">{money(loanB.regularPayment)}</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2 text-muted-foreground">{costLabel}</td>
                    <td className="px-3.5 py-2 text-right">{show(loan.tceaRate * 100)} %</td>
                    <td className="px-3.5 py-2 text-right">{show(loanB.tceaRate * 100)} %</td>
                  </tr>
                  <tr className="font-semibold">
                    <td className="px-3.5 py-2">{t.total}</td>
                    <td className={cn("px-3.5 py-2 text-right", loan.totalPaid < loanB.totalPaid && "text-success")}>
                      {money(loan.totalPaid)}
                    </td>
                    <td className={cn("px-3.5 py-2 text-right", loanB.totalPaid < loan.totalPaid && "text-success")}>
                      {money(loanB.totalPaid)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Amortization Schedule */}
      {loan && (
        <section aria-labelledby={`${id}-schedule`} className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id={`${id}-schedule`} className="text-lg font-semibold tracking-tight">
              {t.schedule} ({loan.actualMonths} {t.monthsUnit})
            </h2>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={downloadXlsx}>
                <FileSpreadsheetIcon />
                {t.downloadXlsx}
              </Button>
              <Button variant="outline" size="sm" onClick={downloadCsv}>
                <DownloadIcon />
                {t.download}
              </Button>
            </div>
          </div>
          <ScheduleTable loan={loan} headers={headers} vatLabel={t.vatLabel} prepayLabel={t.prepayCol} money={money} labelId={`${id}-schedule`} />
        </section>
      )}
    </div>
  );
}
