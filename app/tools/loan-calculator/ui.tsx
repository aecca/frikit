import { cn } from "cn";
import { ChevronRightIcon, DownloadIcon, FileSpreadsheetIcon, ScaleIcon } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { useLanguagesValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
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
  const [rateBText, setRateBText] = useState("14.5");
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
    const trimmed = text.trim();
    if (!trimmed) return fallback;
    const v = parseNumber(trimmed.replace(/%\s*$/, ""), locale);
    return v ?? Number.NaN;
  };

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
    doublePayments,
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

  // Quiet summary of active advanced conditions
  const activeConditionSummary = [
    bankInput.desgravamenPct > 0 && `${show(bankInput.desgravamenPct)}%`,
    bankInput.doublePayments && system === "french" && "×2 jul/dic",
    bankInput.interestVatPct > 0 && `${t.vatLabel} ${show(bankInput.interestVatPct, 0)}%`,
    bankInput.graceMonths > 0 && `${bankInput.graceMonths}m`,
    bankInput.prepayAmount > 0 && t.prepayCol,
  ]
    .filter(Boolean)
    .join(" · ");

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
        {/* Left: Calm Primary Controls */}
        <div className="grid content-start gap-5">
          <div className="grid gap-2">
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

          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8.5rem] sm:items-end">
            <div className="grid gap-2">
              <Label htmlFor={`${id}-amount`}>{t.amount}</Label>
              <NumberField id={`${id}-amount`} value={amountText} onChange={setAmountText} className="w-full text-left" {...invalid("amount")} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`${id}-down`}>{t.downPaymentLabel}</Label>
              <div className="flex items-center gap-1.5">
                <NumberField id={`${id}-down`} value={downPctText} onChange={setDownPctText} className="w-full" />
                <span className="text-sm text-muted-foreground">%</span>
              </div>
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor={`${id}-rate`}>{t.rate}</Label>
            <div className="flex items-center gap-2">
              <NumberField id={`${id}-rate`} value={rateText} onChange={setRateText} className="w-24" {...invalid("rate")} />
              <span className="text-muted-foreground">%</span>
              <Select items={kindItems} value={kind} onValueChange={(next) => next && setChosenKind(next)}>
                <SelectTrigger aria-label={t.kind} className="ml-1 min-w-0 flex-1 [contain:inline-size]">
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

          <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end">
            <div className="grid gap-2">
              <Label htmlFor={`${id}-months`}>{t.months}</Label>
              <div className="flex items-center gap-2">
                <NumberField id={`${id}-months`} inputMode="numeric" value={monthsText} onChange={setMonthsText} className="w-24" {...invalid("months")} />
                <span className="text-sm text-muted-foreground">{t.monthsUnit}</span>
              </div>
            </div>
            <div className="grid gap-2">
              <Label>{t.systemLabel}</Label>
              <SegmentedControl
                aria-label={t.systemLabel}
                value={system}
                onValueChange={setSystem}
                options={[
                  { value: "french", label: t.systems.french },
                  { value: "sac", label: t.systems.sac },
                ]}
              />
            </div>
          </div>

          {/* Progressive Disclosure: Bank Fees, Double Payments, Grace & Prepayment */}
          <details className="group border-t pt-4">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-foreground/90 select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
              <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-90" />
              <span className="truncate">{t.fees}, {t.graceLabel.toLowerCase()} &amp; {t.prepayCol.toLowerCase()}</span>
              {activeConditionSummary && (
                <span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground tabular-nums">
                  {activeConditionSummary}
                </span>
              )}
            </summary>

            <div className="mt-4 grid gap-4">
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-desg`} className="text-xs font-normal text-muted-foreground">
                    {t.desgravamenLabel}
                  </Label>
                  <div className="flex items-center gap-1.5">
                    <NumberField id={`${id}-desg`} value={desgravamenText} onChange={setDesgravamenText} placeholder="0.05" className="w-24" />
                    <span className="text-xs text-muted-foreground">% / mes</span>
                  </div>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-fees`} className="text-xs font-normal text-muted-foreground">
                    {t.fees}
                  </Label>
                  <NumberField id={`${id}-fees`} value={feesText} onChange={setFeesText} placeholder={show(0)} className="w-full text-left" {...invalid("fees")} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-open`} className="text-xs font-normal text-muted-foreground">
                    {t.openingFeeLabel}
                  </Label>
                  <div className="flex items-center gap-1.5">
                    <NumberField id={`${id}-open`} value={openingPctText} onChange={setOpeningPctText} placeholder="0" className="w-24" />
                    <span className="text-xs text-muted-foreground">%</span>
                  </div>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-vat`} className="text-xs font-normal text-muted-foreground">
                    {t.interestVatLabel}
                  </Label>
                  <div className="flex items-center gap-1.5">
                    <NumberField id={`${id}-vat`} value={vatPctText} onChange={setVatPctText} placeholder="0" className="w-24" />
                    <span className="text-xs text-muted-foreground">%</span>
                  </div>
                </div>
              </div>

              {system === "french" && (
                <Label className="flex w-fit items-center gap-2 text-sm font-normal">
                  <Checkbox checked={doublePayments} onCheckedChange={(v) => setDoublePayments(v === true)} />
                  {t.doublePaymentsLabel}
                </Label>
              )}

              <div className="grid gap-3 border-t pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-xs font-normal text-muted-foreground">{t.graceLabel}</Label>
                  <SegmentedControl
                    aria-label={t.graceLabel}
                    value={graceMode}
                    onValueChange={setGraceMode}
                    options={[
                      { value: "none", label: t.graceModes.none },
                      { value: "partial", label: t.graceModes.partial },
                      { value: "total", label: t.graceModes.total },
                    ]}
                  />
                </div>
                {graceMode !== "none" && (
                  <div className="flex items-center gap-2">
                    <NumberField inputMode="numeric" value={graceMonthsText} onChange={setGraceMonthsText} className="w-20" />
                    <span className="text-xs text-muted-foreground">{t.monthsUnit}</span>
                  </div>
                )}
              </div>

              <div className="grid gap-3 border-t pt-4">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_6.5rem]">
                  <div className="grid gap-1.5">
                    <Label htmlFor={`${id}-prepay`} className="text-xs font-normal text-muted-foreground">
                      {t.prepayLabel}
                    </Label>
                    <NumberField id={`${id}-prepay`} value={prepayText} onChange={setPrepayText} placeholder={show(0)} className="w-full text-left" />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor={`${id}-pmonth`} className="text-xs font-normal text-muted-foreground">
                      {t.prepayMonthLabel}
                    </Label>
                    <NumberField id={`${id}-pmonth`} inputMode="numeric" value={prepayMonthText} onChange={setPrepayMonthText} className="w-full" />
                  </div>
                </div>
                <SegmentedControl
                  aria-label={t.prepayLabel}
                  value={prepayMode}
                  onValueChange={setPrepayMode}
                  options={[
                    { value: "reduceTerm", label: t.prepayModes.reduceTerm },
                    { value: "reducePayment", label: t.prepayModes.reducePayment },
                  ]}
                />
              </div>
            </div>
          </details>
        </div>

        {/* Right: Single Calm Summary Card (Frikit Native Style) */}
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
              <CopyButton value={loan ? money(loan.regularPayment) : ""} />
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
                    <span>{t.principalLabel} {composition.pPct.toFixed(0)}%</span>
                    <span>{t.interest} {composition.iPct.toFixed(0)}%</span>
                    {composition.fPct >= 0.5 && <span>{t.feesTotal} {composition.fPct.toFixed(0)}%</span>}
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
                  TEA <strong className="font-medium text-foreground">{show(loan.effectiveRate * 100)} %</strong> · {costLabel}{" "}
                  <strong className="font-medium text-foreground">{show(loan.tceaRate * 100)} %</strong>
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

      {/* Side-by-side Offer Comparator (Clean, On-Demand) */}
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
              <Label className="text-xs font-normal text-muted-foreground">{t.offerB} · {t.rate} (%)</Label>
              <NumberField value={rateBText} onChange={setRateBText} className="w-full text-left" />
            </div>
            <div className="grid gap-1.5">
              <Label className="text-xs font-normal text-muted-foreground">{t.offerB} · {t.desgravamenLabel} (%)</Label>
              <NumberField value={desgBText} onChange={setDesgBText} className="w-full text-left" />
            </div>
            <div className="grid gap-1.5">
              <Label className="text-xs font-normal text-muted-foreground">{t.offerB} · {t.openingFeeLabel} (%)</Label>
              <NumberField value={openingBText} onChange={setOpeningBText} className="w-full text-left" />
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
