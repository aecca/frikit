import { DownloadIcon, FileSpreadsheetIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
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
  const locale = useNumberLocale(lang);
  const [mode, setMode] = useState<"compound" | "irr">("compound");

  // Compound inputs
  const [initialText, setInitialText] = useState("10000");
  const [monthlyText, setMonthlyText] = useState("500");
  const [rateText, setRateText] = useState("9.5");
  const [yearsText, setYearsText] = useState("15");
  const [inflationText, setInflationText] = useState("3");
  const [compFreq, setCompFreq] = useState<"12" | "4" | "1">("12");

  // NPV/IRR inputs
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
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-4">
        <SegmentedControl
          aria-label={t.modeLabel}
          value={mode}
          onValueChange={setMode}
          options={[
            { value: "compound", label: t.modes.compound },
            { value: "irr", label: t.modes.irr },
          ]}
        />

        {mode === "compound" ? (
          <>
            {/* KPI Summary Cards */}
            <dl className="grid gap-3 sm:grid-cols-3 tabular-nums">
              <div className="rounded-xl border bg-card p-4">
                <dt className="text-xs text-muted-foreground">{t.finalBalance}</dt>
                <dd className="mt-1 text-2xl font-semibold tracking-tight">{formatNumber(compound.finalBalance, locale, 2)}</dd>
                {read(inflationText, 0) > 0 && (
                  <dd className="mt-0.5 text-xs text-muted-foreground">
                    {t.realPower}: {formatNumber(compound.realFinalBalance, locale, 2)}
                  </dd>
                )}
              </div>
              <div className="rounded-xl border bg-card p-4">
                <dt className="text-xs text-muted-foreground">{t.totalContributed}</dt>
                <dd className="mt-1 text-2xl font-semibold tracking-tight">{formatNumber(compound.totalContributed, locale, 2)}</dd>
              </div>
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
                <dt className="text-xs text-emerald-700 dark:text-emerald-400">{t.totalInterest}</dt>
                <dd className="mt-1 text-2xl font-semibold tracking-tight text-emerald-700 dark:text-emerald-400">
                  +{formatNumber(compound.totalInterest, locale, 2)}
                </dd>
              </div>
            </dl>

            {/* Stacked Yearly Growth SVG Chart */}
            <section className="grid gap-2 rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <h2 className="font-semibold">{t.chartTitle}</h2>
                <div className="flex gap-3 text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-xs bg-[var(--chart-1)]" />
                    {t.colContributed}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-xs bg-brand" />
                    {t.colInterest}
                  </span>
                </div>
              </div>
              <svg viewBox="0 0 720 220" role="img" aria-label={t.chartTitle} className="h-52 w-full">
                {compound.rows.map((row, idx) => {
                  const n = compound.rows.length;
                  const slot = 700 / n;
                  const barW = Math.max(4, Math.min(36, slot * 0.72));
                  const x = 10 + idx * slot + (slot - barW) / 2;
                  const totalH = (row.balance / maxBal) * 184;
                  const contribH = (row.contributed / maxBal) * 184;
                  const intH = Math.max(0, totalH - contribH);
                  const baseY = 196;
                  return (
                    <g key={row.year}>
                      <rect x={x} y={baseY - contribH} width={barW} height={contribH} rx="2" fill="var(--chart-1)" />
                      <rect x={x} y={baseY - totalH} width={barW} height={intH} rx="2" fill="var(--brand)" />
                      {(n <= 15 || idx === 0 || idx === n - 1 || (idx + 1) % Math.ceil(n / 8) === 0) && (
                        <text x={x + barW / 2} y={214} textAnchor="middle" fontSize="10" fill="currentColor" fillOpacity="0.6">
                          {row.year}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </section>

            {/* Yearly Table */}
            <div className="max-h-60 overflow-auto rounded-xl border bg-card">
              <table className="w-full border-collapse text-xs tabular-nums">
                <thead className="sticky top-0 bg-muted/95 backdrop-blur">
                  <tr>
                    {headers.map((h, i) => (
                      <th key={h} className={`border-b px-3 py-2 font-semibold ${i === 0 ? "text-left" : "text-right"}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {compound.rows.map((r) => (
                    <tr key={r.year} className="border-b last:border-b-0 hover:bg-muted/35">
                      <td className="px-3 py-1.5 text-muted-foreground">{r.year}</td>
                      <td className="px-3 py-1.5 text-right">{formatNumber(r.contributed, locale, 2)}</td>
                      <td className="px-3 py-1.5 text-right text-emerald-700 dark:text-emerald-400">+{formatNumber(r.interest, locale, 2)}</td>
                      <td className="px-3 py-1.5 text-right font-semibold">{formatNumber(r.balance, locale, 2)}</td>
                      <td className="px-3 py-1.5 text-right text-muted-foreground">{formatNumber(r.realBalance, locale, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            {/* NPV / IRR Cards */}
            <dl className="grid gap-3 sm:grid-cols-3 tabular-nums">
              <div className="rounded-xl border bg-card p-4">
                <dt className="text-xs text-muted-foreground">{t.npvLabel}</dt>
                <dd className={`mt-1 text-2xl font-semibold ${evaluation.npv >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-destructive"}`}>
                  {formatNumber(evaluation.npv, locale, 2)}
                </dd>
                <dd className="mt-0.5 text-xs text-muted-foreground">
                  {evaluation.npv >= 0 ? t.viable : t.notViable}
                </dd>
              </div>
              <div className="rounded-xl border bg-card p-4">
                <dt className="text-xs text-muted-foreground">{t.irrLabel}</dt>
                <dd className="mt-1 text-2xl font-semibold">
                  {evaluation.irr !== null ? `${formatNumber(evaluation.irr * 100, locale, 2)} %` : "—"}
                </dd>
              </div>
              <div className="rounded-xl border bg-card p-4">
                <dt className="text-xs text-muted-foreground">{t.paybackLabel}</dt>
                <dd className="mt-1 text-2xl font-semibold">
                  {evaluation.paybackPeriod !== null ? `${formatNumber(evaluation.paybackPeriod, locale, 2)} ${t.periodsUnit}` : "—"}
                </dd>
              </div>
            </dl>

            {/* Cash Flows Table */}
            <div className="overflow-auto rounded-xl border bg-card">
              <table className="w-full border-collapse text-xs tabular-nums">
                <thead className="bg-muted/80">
                  <tr>
                    <th className="border-b px-3 py-2 text-left font-semibold">{t.periodCol}</th>
                    <th className="border-b px-3 py-2 text-right font-semibold">{t.flowCol}</th>
                    <th className="border-b px-3 py-2 text-right font-semibold">{t.cumulativeCol}</th>
                  </tr>
                </thead>
                <tbody>
                  {flows.map((cf, idx) => (
                    <tr key={`cf-${idx}`} className="border-b last:border-b-0">
                      <td className="px-3 py-1.5 text-muted-foreground">t = {idx}</td>
                      <td className={`px-3 py-1.5 text-right font-medium ${cf < 0 ? "text-destructive" : "text-emerald-700 dark:text-emerald-400"}`}>
                        {formatNumber(cf, locale, 2)}
                      </td>
                      <td className="px-3 py-1.5 text-right">{formatNumber(evaluation.cumulative[idx] ?? 0, locale, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        {mode === "compound" ? (
          <>
            <PanelGroup label={t.paramsHeading}>
              <div className="grid gap-2.5">
                <div className="grid gap-1">
                  <Label className="text-xs font-normal text-muted-foreground">{t.initialLabel}</Label>
                  <NumberField value={initialText} onChange={setInitialText} className="w-full text-left" />
                </div>
                <div className="grid gap-1">
                  <Label className="text-xs font-normal text-muted-foreground">{t.monthlyLabel}</Label>
                  <NumberField value={monthlyText} onChange={setMonthlyText} className="w-full text-left" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="grid gap-1">
                    <Label className="text-xs font-normal text-muted-foreground">{t.rateLabel}</Label>
                    <NumberField value={rateText} onChange={setRateText} className="w-full text-left" />
                  </div>
                  <div className="grid gap-1">
                    <Label className="text-xs font-normal text-muted-foreground">{t.yearsLabel}</Label>
                    <NumberField inputMode="numeric" value={yearsText} onChange={setYearsText} className="w-full text-left" />
                  </div>
                </div>
                <div className="grid gap-1">
                  <Label className="text-xs font-normal text-muted-foreground">{t.inflationLabel}</Label>
                  <NumberField value={inflationText} onChange={setInflationText} className="w-full text-left" />
                </div>
                <div className="grid gap-1">
                  <Label className="text-xs font-normal text-muted-foreground">{t.freqLabel}</Label>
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
            </PanelGroup>

            <PanelResult>
              <Button
                size="lg"
                className="w-full"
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
                className="w-full"
                onClick={() => {
                  saveBlob(new Blob([`\uFEFF${compoundToCsv(compound.rows, headers)}`], { type: "text/csv;charset=utf-8" }), "interes-compuesto.csv");
                }}
              >
                <DownloadIcon />
                CSV
              </Button>
            </PanelResult>
          </>
        ) : (
          <PanelGroup label={t.irrParamsHeading}>
            <div className="grid gap-2.5">
              <div className="grid gap-1">
                <Label className="text-xs font-normal text-muted-foreground">{t.discountRateLabel}</Label>
                <NumberField value={discountText} onChange={setDiscountText} className="w-full text-left" />
              </div>
              <div className="grid gap-1">
                <Label className="text-xs font-normal text-muted-foreground">{t.flowsLabel}</Label>
                <Textarea
                  rows={8}
                  value={flowsText}
                  onChange={(e) => setFlowsText(e.target.value)}
                  className="font-mono text-xs"
                />
                <p className="text-xs text-pretty text-muted-foreground">{t.flowsHint}</p>
              </div>
            </div>
          </PanelGroup>
        )}
      </Panel>
    </Workspace>
  );
}
