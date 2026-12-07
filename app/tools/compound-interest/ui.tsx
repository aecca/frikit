import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { ChevronRightIcon, DownloadIcon, FileSpreadsheetIcon } from "~/components/icons";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import {
  calculateCompound,
  compoundToCsv,
  compoundToXlsx,
  evaluateCashFlows,
  parseCashFlows,
} from "./logic";

export default function CompoundInterestTool({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["compound-interest"];
  const t = texts.ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [mode, setMode] = useState<"compound" | "irr">("compound");

  const [initialText, setInitialText] = useState("10000");
  const [monthlyText, setMonthlyText] = useState("500");
  const [rateText, setRateText] = useState("9.5");
  const [yearsText, setYearsText] = useState("15");
  const [inflationText, setInflationText] = useState("3");
  const [compFreq, setCompFreq] = useState<"12" | "4" | "1">("12");

  const [discountText, setDiscountText] = useState("10");
  const [flowsText, setFlowsText] = useState("-50000\n16000\n18000\n21000\n24000");

  const read = (s: string, fallback = 0) => parseNumber(s, locale) ?? fallback;
  const compound = useMemo(
    () =>
      calculateCompound({
        initial: read(initialText, 0),
        monthlyContribution: read(monthlyText, 0),
        annualRatePct: read(rateText, 0),
        years: read(yearsText, 10),
        inflationPct: read(inflationText, 0),
        compoundsPerYear: Number(compFreq) as 12 | 4 | 1,
      }),
    [initialText, monthlyText, rateText, yearsText, inflationText, compFreq, locale],
  );

  const flows = useMemo(() => parseCashFlows(flowsText), [flowsText]);
  const evaluation = useMemo(() => evaluateCashFlows(flows, read(discountText, 10)), [flows, discountText, locale]);

  const maxBal = Math.max(1, compound.finalBalance);
  const headers = [t.colYear, t.colContributed, t.colInterest, t.colTotal, t.colReal];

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
            {/* Left: Inputs */}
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

              <div className="grid grid-cols-3 items-end gap-3">
                <div className="grid gap-2">
                  <Label htmlFor={`${id}-rate`}>{t.rateLabel}</Label>
                  <NumberField id={`${id}-rate`} value={rateText} onChange={setRateText} className="w-full text-left" />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor={`${id}-years`}>{t.yearsLabel}</Label>
                  <NumberField id={`${id}-years`} inputMode="numeric" value={yearsText} onChange={setYearsText} className="w-full text-left" />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor={`${id}-inf`}>{t.inflationLabel}</Label>
                  <NumberField id={`${id}-inf`} value={inflationText} onChange={setInflationText} className="w-full text-left" />
                </div>
              </div>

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
            </div>

            {/* Right: Calm Summary Card */}
            <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                <div className="grid min-w-0 gap-1">
                  <span className="text-sm text-muted-foreground">{t.finalBalance}</span>
                  <output className="text-4xl font-semibold tracking-tight break-all tabular-nums">
                    {formatNumber(compound.finalBalance, locale, 2)}
                  </output>
                </div>
                <CopyButton value={compound.finalBalance.toFixed(2)} />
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

          {/* Growth Chart */}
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

          {/* Yearly Table + Export */}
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
                        saveBlob(new Blob([`\uFEFF${compoundToCsv(compound.rows, headers)}`], { type: "text/csv;charset=utf-8" }), "interes-compuesto.csv");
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
        <div className="grid gap-10">
          <div className="grid gap-10 md:grid-cols-2 md:gap-12">
            <div className="grid content-start gap-5">
              <div className="grid gap-2">
                <Label htmlFor={`${id}-disc`}>{t.discountRateLabel}</Label>
                <NumberField id={`${id}-disc`} value={discountText} onChange={setDiscountText} className="w-32 text-left" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${id}-flows`}>{t.flowsLabel}</Label>
                <Textarea
                  id={`${id}-flows`}
                  rows={7}
                  value={flowsText}
                  onChange={(e) => setFlowsText(e.target.value)}
                  className="font-mono text-sm"
                />
                <p className="text-xs text-pretty text-muted-foreground">{t.flowsHint}</p>
              </div>
            </div>

            <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
              <div className="grid gap-1">
                <span className="text-sm text-muted-foreground">{t.npvLabel}</span>
                <output className={`text-4xl font-semibold tracking-tight tabular-nums ${evaluation.npv >= 0 ? "text-success" : "text-destructive"}`}>
                  {formatNumber(evaluation.npv, locale, 2)}
                </output>
                <p className="text-sm text-muted-foreground">{evaluation.npv >= 0 ? t.viable : t.notViable}</p>
              </div>
              <dl className="grid gap-2.5 border-t pt-4 text-sm tabular-nums">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">{t.irrLabel}</dt>
                  <dd className="font-medium">
                    {evaluation.irr !== null ? `${formatNumber(evaluation.irr * 100, locale, 2)} %` : "—"}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">{t.paybackLabel}</dt>
                  <dd className="font-medium">
                    {evaluation.paybackPeriod !== null ? `${formatNumber(evaluation.paybackPeriod, locale, 2)} ${t.periodsUnit}` : "—"}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div tabIndex={0} role="region" aria-label={t.flowsLabel} className="overflow-auto rounded-xl border bg-card">
            <table className="w-full text-sm tabular-nums">
              <thead className="border-b bg-card text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2.5 text-left font-medium">{t.periodCol}</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">{t.flowCol}</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">{t.cumulativeCol}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {flows.map((cf, idx) => (
                  <tr key={`cf-${idx}`}>
                    <td className="px-4 py-2 text-muted-foreground">t = {idx}</td>
                    <td className={`px-4 py-2 text-right font-medium ${cf < 0 ? "text-destructive" : "text-success"}`}>
                      {formatNumber(cf, locale, 2)}
                    </td>
                    <td className="px-4 py-2 text-right">{formatNumber(evaluation.cumulative[idx] ?? 0, locale, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
