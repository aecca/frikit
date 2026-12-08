import { cn } from "cn";
import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { ChevronRightIcon, DownloadIcon, FileSpreadsheetIcon } from "~/components/icons";
import { LinkButton } from "~/components/link-button";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { saveBlob } from "~/lib/download";
import { useLinkState } from "~/lib/link-state";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Frequency, linkFields, linkValues, type Mode, start, valuesFrom } from "./link";
import {
  type Compounding,
  calculateCompound,
  compoundToCsv,
  compoundToXlsx,
  evaluateFlows,
  type RateKind,
  type Recovery,
  rateKinds,
  readFlows,
} from "./logic";

type Texts = Messages["tools"]["compound-interest"]["ui"];

const dayMs = 86_400_000;

function FlowsView({
  t,
  locale,
  discountText,
  setDiscountText,
  flowsText,
  setFlowsText,
  link,
}: {
  t: Texts;
  locale: string;
  discountText: string;
  setDiscountText: (text: string) => void;
  flowsText: string;
  setFlowsText: (text: string) => void;
  link: string;
}) {
  const id = useId();
  const reading = useMemo(() => readFlows(flowsText, locale), [flowsText, locale]);
  const parsedRate = parseNumber(discountText, locale);
  const rate = parsedRate !== null && parsedRate > -100 ? parsedRate : null;
  const rateOk = rate !== null;
  const enough = reading.problem === null && reading.flows.length >= 2;
  const evaluation = useMemo(() => (rate !== null && enough ? evaluateFlows(reading.flows, rate) : null), [rate, enough, reading]);

  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const amount = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (value: number) => amount.format(value);
  const list = new Intl.ListFormat(locale, { type: "conjunction" });
  const quote = (text: string) => (locale.startsWith("en") ? `“${text}”` : `«${text}»`);

  const flowProblem =
    reading.problem === "unread"
      ? t.unread(list.format(reading.unread.slice(0, 6).map(quote)))
      : reading.problem === "mixed"
        ? t.mixedFlows
        : reading.problem === "dates"
          ? t.mixedDates
          : reading.flows.length < 2
            ? t.fewFlows
            : null;

  const amounts = reading.flows.map((flow) => flow.amount);
  const signs = amounts.some((amount) => amount < 0) && amounts.some((amount) => amount > 0);
  const irrs = evaluation?.irrs ?? [];
  const irrNote = !evaluation ? null : !signs ? t.noSignChange : irrs.length === 0 ? t.noIrr : irrs.length > 1 ? t.manyIrr(list.format(irrs.map((irr) => percent.format(irr)))) : null;

  const recovery = (value: Recovery | null) => {
    if (!evaluation) return "—";
    if (!value) return t.notRecovered;
    if (value.day !== null) return dateFormat.format(value.day * dayMs);
    return `${formatNumber(value.periods, locale, 2)} ${t.periodsUnit}`;
  };

  return (
    <div className="grid gap-10">
      <div className="grid gap-10 md:grid-cols-2 md:gap-12">
        <div className="grid content-start gap-5">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-rate`}>{reading.dated ? t.datedDiscountRateLabel : t.discountRateLabel}</Label>
            <NumberField
              id={`${id}-rate`}
              value={discountText}
              onChange={setDiscountText}
              aria-invalid={!rateOk || undefined}
              aria-describedby={rateOk ? undefined : `${id}-rate-problem`}
              className="w-32 text-left"
            />
            {!rateOk && (
              <p id={`${id}-rate-problem`} className="text-sm text-pretty text-destructive">
                {t.rateProblem}
              </p>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-flows`}>{t.flowsLabel}</Label>
            <Textarea
              id={`${id}-flows`}
              rows={7}
              value={flowsText}
              onChange={(event) => setFlowsText(event.target.value)}
              aria-invalid={flowProblem !== null || undefined}
              aria-describedby={`${id}-hint${flowProblem ? ` ${id}-problem` : ""}`}
              className="font-mono text-sm"
            />
            <p id={`${id}-hint`} className="text-xs text-pretty text-muted-foreground">
              {t.flowsHint}
            </p>
            {flowProblem && (
              <p id={`${id}-problem`} className="text-sm text-pretty text-destructive">
                {flowProblem}
              </p>
            )}
          </div>
        </div>

        <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
            <div className="grid min-w-0 gap-1">
              <span className="text-sm text-muted-foreground">{t.npvLabel}</span>
              <output
                aria-live="polite"
                className={cn(
                  "text-4xl font-semibold tracking-tight break-all tabular-nums",
                  evaluation && (evaluation.npv >= 0 ? "text-success" : "text-destructive"),
                )}
              >
                {evaluation ? money(evaluation.npv) : "—"}
              </output>
              {evaluation && <p className="text-sm text-muted-foreground">{evaluation.npv >= 0 ? t.viable : t.notViable}</p>}
            </div>
            <LinkButton link={link} />
          </div>
          <dl className="grid gap-2.5 border-t pt-4 text-sm tabular-nums">
            {[
              { label: reading.dated ? t.datedIrrLabel : t.irrLabel, value: irrs.length > 0 ? irrs.map((irr) => percent.format(irr)).join(" · ") : "—" },
              { label: t.paybackLabel, value: recovery(evaluation?.payback ?? null) },
              { label: t.discountedPaybackLabel, value: recovery(evaluation?.discountedPayback ?? null) },
            ].map((row) => (
              <div key={row.label} className="flex items-baseline justify-between gap-4">
                <dt className="text-muted-foreground">{row.label}</dt>
                <dd className="text-right font-medium">{row.value}</dd>
              </div>
            ))}
          </dl>
          {irrNote && <p className="border-t pt-4 text-sm text-pretty text-muted-foreground">{irrNote}</p>}
        </div>
      </div>

      {evaluation && (
        <div tabIndex={0} role="region" aria-label={t.flowsLabel} className="overflow-auto rounded-xl border bg-card">
          <table className="w-full text-sm tabular-nums">
            <thead className="border-b bg-card text-muted-foreground">
              <tr>
                {[reading.dated ? t.dateCol : t.periodCol, t.flowCol, t.cumulativeCol, t.discountedCol, t.discountedCumulativeCol].map((name, index) => (
                  <th key={name} scope="col" className={cn("px-4 py-2.5 font-medium whitespace-nowrap", index === 0 ? "text-left" : "text-right")}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {evaluation.rows.map((row, index) => (
                <tr key={index}>
                  <td className="px-4 py-2 whitespace-nowrap text-muted-foreground">{row.day === null ? index : dateFormat.format(row.day * dayMs)}</td>
                  <td className={cn("px-4 py-2 text-right font-medium", row.amount < 0 ? "text-destructive" : "text-success")}>{money(row.amount)}</td>
                  <td className="px-4 py-2 text-right">{money(row.cumulative)}</td>
                  <td className="px-4 py-2 text-right">{money(row.discounted)}</td>
                  <td className="px-4 py-2 text-right">{money(row.discountedCumulative)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function CompoundInterestTool({ lang }: { lang: Lang }) {
  const t = useMessages().tools["compound-interest"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [mode, setMode] = useState<Mode>(start.mode);

  const [initialText, setInitialText] = useState(start.initial);
  const [monthlyText, setMonthlyText] = useState(start.monthly);
  const [rateText, setRateText] = useState(start.rate);
  const [kind, setKind] = useState<RateKind>(start.kind);
  const [yearsText, setYearsText] = useState(start.years);
  const [inflationText, setInflationText] = useState(start.inflation);
  const [compFreq, setCompFreq] = useState<Frequency>(start.freq);
  const [discountText, setDiscountText] = useState(start.discount);
  const [flowsText, setFlowsText] = useState(start.flows);
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues({
      mode,
      initial: initialText,
      monthly: monthlyText,
      rate: rateText,
      kind,
      freq: compFreq,
      years: yearsText,
      inflation: inflationText,
      discount: discountText,
      flows: flowsText,
    }),
    defaults: linkValues(start),
    apply: (found) => {
      const next = valuesFrom(found);
      setMode(next.mode);
      setInitialText(next.initial);
      setMonthlyText(next.monthly);
      setRateText(next.rate);
      setKind(next.kind);
      setCompFreq(next.freq);
      setYearsText(next.years);
      setInflationText(next.inflation);
      setDiscountText(next.discount);
      setFlowsText(next.flows);
    },
  });

  const read = (s: string, fallback = 0) => parseNumber(s, locale) ?? fallback;
  const compound = useMemo(
    () =>
      calculateCompound({
        initial: read(initialText, 0),
        monthlyContribution: read(monthlyText, 0),
        ratePct: read(rateText, 0),
        kind,
        compoundsPerYear: Number(compFreq) as Compounding,
        years: read(yearsText, 10),
        inflationPct: read(inflationText, 0),
      }),
    [initialText, monthlyText, rateText, kind, yearsText, inflationText, compFreq, locale],
  );

  const maxBal = Math.max(1, compound.finalBalance);
  const headers = [t.colYear, t.colContributed, t.colInterest, t.colTotal, t.colReal];
  const kindItems = rateKinds.map((value) => ({ value, label: t.rateKinds[value] }));
  const ratePercent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 4 });

  return (
    <div className="grid gap-8">
      <div>
        <SegmentedControl
          aria-label={t.modeLabel}
          value={mode}
          onValueChange={setMode}
          options={[
            { value: "compound", label: t.modes.compound },
            { value: "irr", label: t.modes.irr },
          ]}
        />
      </div>

      {mode === "compound" ? (
        <div className="grid gap-10">
          <div className="grid gap-10 md:grid-cols-2 md:gap-12">
            <div className="grid content-start gap-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor={`${id}-init`}>{t.initialLabel}</Label>
                  <NumberField id={`${id}-init`} value={initialText} onChange={setInitialText} className="w-full text-left" />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor={`${id}-monthly`}>{t.monthlyLabel}</Label>
                  <NumberField id={`${id}-monthly`} value={monthlyText} onChange={setMonthlyText} className="w-full text-left" />
                </div>
              </div>

              <div className="grid gap-2">
                <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor={`${id}-rate`}>{t.rateLabel}</Label>
                    <NumberField
                      id={`${id}-rate`}
                      value={rateText}
                      onChange={setRateText}
                      aria-describedby={`${id}-equivalent`}
                      className="w-full text-left"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor={`${id}-kind`}>{t.rateKindLabel}</Label>
                    <Select items={kindItems} value={kind} onValueChange={(next) => next && setKind(next)}>
                      <SelectTrigger id={`${id}-kind`} className="w-full [contain:inline-size]">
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
                <p id={`${id}-equivalent`} className="text-xs text-pretty text-muted-foreground tabular-nums">
                  {t.equivalent(ratePercent.format(compound.effectiveRate), ratePercent.format(compound.monthlyRate))}
                </p>
              </div>

              {kind === "nominal" && (
                <div className="grid gap-2">
                  <Label>{t.freqLabel}</Label>
                  <SegmentedControl
                    aria-label={t.freqLabel}
                    value={compFreq}
                    onValueChange={setCompFreq}
                    options={[
                      { value: "12", label: t.freqs.monthly },
                      { value: "4", label: t.freqs.quarterly },
                      { value: "1", label: t.freqs.annual },
                    ]}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 items-end gap-4">
                <div className="grid gap-2">
                  <Label htmlFor={`${id}-years`}>{t.yearsLabel}</Label>
                  <NumberField id={`${id}-years`} inputMode="numeric" value={yearsText} onChange={setYearsText} className="w-full text-left" />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor={`${id}-inf`}>{t.inflationLabel}</Label>
                  <NumberField id={`${id}-inf`} value={inflationText} onChange={setInflationText} className="w-full text-left" />
                </div>
              </div>
            </div>

            <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                <div className="grid min-w-0 gap-1">
                  <span className="text-sm text-muted-foreground">{t.finalBalance}</span>
                  <output className="text-4xl font-semibold tracking-tight break-all tabular-nums">
                    {formatNumber(compound.finalBalance, locale, 2)}
                  </output>
                </div>
                <div className="flex flex-wrap gap-2">
                  <CopyButton value={compound.finalBalance.toFixed(2)} />
                  <LinkButton link={link} />
                </div>
              </div>

              <dl className="grid gap-2.5 border-t pt-4 text-sm tabular-nums">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">{t.totalContributed}</dt>
                  <dd className="font-medium">{formatNumber(compound.totalContributed, locale, 2)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">{t.totalInterest}</dt>
                  <dd className="font-medium text-success">+{formatNumber(compound.totalInterest, locale, 2)}</dd>
                </div>
                {read(inflationText, 0) > 0 && (
                  <div className="flex items-baseline justify-between gap-4 border-t pt-2.5">
                    <dt className="text-muted-foreground">{t.realPower}</dt>
                    <dd className="font-medium">{formatNumber(compound.realFinalBalance, locale, 2)}</dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          <section className="grid gap-3 rounded-xl border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <h2 className="text-sm font-medium">{t.chartTitle}</h2>
              <div className="flex gap-4 text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[var(--chart-1)]" />
                  {t.colContributed}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-brand" />
                  {t.colInterest}
                </span>
              </div>
            </div>
            <svg viewBox="0 0 720 210" role="img" aria-label={t.chartTitle} className="h-48 w-full">
              {compound.rows.map((row, idx) => {
                const n = compound.rows.length;
                const slot = 700 / n;
                const barW = Math.max(4, Math.min(34, slot * 0.7));
                const x = 10 + idx * slot + (slot - barW) / 2;
                const totalH = (row.balance / maxBal) * 176;
                const contribH = (row.contributed / maxBal) * 176;
                const intH = Math.max(0, totalH - contribH);
                const baseY = 188;
                return (
                  <g key={row.year}>
                    <rect x={x} y={baseY - contribH} width={barW} height={contribH} rx="2" fill="var(--chart-1)" />
                    <rect x={x} y={baseY - totalH} width={barW} height={intH} rx="2" fill="var(--brand)" />
                    {(n <= 15 || idx === 0 || idx === n - 1 || (idx + 1) % Math.ceil(n / 8) === 0) && (
                      <text x={x + barW / 2} y={204} textAnchor="middle" fontSize="10" fill="currentColor" fillOpacity="0.55">
                        {row.year}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </section>

          <div className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <details open className="group w-full">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium">
                    <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground transition-transform duration-150 group-open:rotate-90" />
                    {t.chartTitle} ({compound.rows.length})
                  </span>
                  <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const bytes = compoundToXlsx(compound.rows, headers);
                        saveBlob(
                          new Blob([bytes.slice()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
                          "interes-compuesto.xlsx",
                        );
                      }}
                    >
                      <FileSpreadsheetIcon />
                      {t.downloadXlsx}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        saveBlob(new Blob([`﻿${compoundToCsv(compound.rows, headers)}`], { type: "text/csv;charset=utf-8" }), "interes-compuesto.csv");
                      }}
                    >
                      <DownloadIcon />
                      CSV
                    </Button>
                  </div>
                </summary>
                <div tabIndex={0} role="region" aria-label={t.chartTitle} className="mt-3 max-h-72 overflow-auto rounded-xl border bg-card">
                  <table className="w-full text-sm tabular-nums">
                    <thead className="sticky top-0 bg-card text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">
                      <tr>
                        {headers.map((h, i) => (
                          <th key={h} scope="col" className={`px-3.5 py-2.5 font-medium ${i === 0 ? "text-left" : "text-right"}`}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {compound.rows.map((r) => (
                        <tr key={r.year} className="hover:bg-muted/35">
                          <td className="px-3.5 py-2 text-muted-foreground">{r.year}</td>
                          <td className="px-3.5 py-2 text-right">{formatNumber(r.contributed, locale, 2)}</td>
                          <td className="px-3.5 py-2 text-right text-success">+{formatNumber(r.interest, locale, 2)}</td>
                          <td className="px-3.5 py-2 text-right font-medium">{formatNumber(r.balance, locale, 2)}</td>
                          <td className="px-3.5 py-2 text-right text-muted-foreground">{formatNumber(r.realBalance, locale, 2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </div>
          </div>
        </div>
      ) : (
        <FlowsView
          t={t}
          locale={locale}
          discountText={discountText}
          setDiscountText={setDiscountText}
          flowsText={flowsText}
          setFlowsText={setFlowsText}
          link={link}
        />
      )}
    </div>
  );
}
