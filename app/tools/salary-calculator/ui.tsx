import { DownloadIcon, FileSpreadsheetIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import {
  calculateSalary,
  type CountrySalaryCode,
  countrySalaryDefaults,
  salaryToCsv,
  salaryToXlsx,
} from "./logic";

const COUNTRIES: CountrySalaryCode[] = ["PE", "MX", "CO", "BR", "CL"];

export default function SalaryCalculator({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["salary-calculator"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);

  const initialCountry: CountrySalaryCode = lang === "pt" ? "BR" : "PE";
  const [country, setCountry] = useState<CountrySalaryCode>(initialCountry);
  const [grossText, setGrossText] = useState(String(countrySalaryDefaults[initialCountry].sampleGross));
  const [pePension, setPePension] = useState<"afp" | "onp">("afp");
  const [peAfpText, setPeAfpText] = useState("11.74");
  const [mxDaysText, setMxDaysText] = useState("15");

  const read = (s: string, fallback = 0) => parseNumber(s, locale) ?? fallback;
  const result = useMemo(
    () =>
      calculateSalary({
        country,
        grossMonthly: read(grossText, 0),
        pePension,
        peAfpPct: read(peAfpText, 11.74),
        mxAguinaldoDays: read(mxDaysText, 15),
      }),
    [country, grossText, pePension, peAfpText, mxDaysText, locale],
  );

  const netPct = result.grossMonthly > 0 ? Math.max(0, Math.min(100, (result.netMonthly / result.grossMonthly) * 100)) : 0;
  const headers = { item: t.colItem, monthly: t.colMonthly, annual: t.colAnnual, pct: "%" };

  function pickCountry(next: CountrySalaryCode) {
    setCountry(next);
    setGrossText(String(countrySalaryDefaults[next].sampleGross));
  }

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-4">
        <div className="flex flex-wrap gap-1.5">
          {COUNTRIES.map((code) => (
            <Button key={code} variant={country === code ? "default" : "outline"} size="sm" onClick={() => pickCountry(code)}>
              {countrySalaryDefaults[code].label}
            </Button>
          ))}
        </div>

        {/* Main KPI Summary */}
        <div className="grid gap-3 sm:grid-cols-3 tabular-nums">
          <div className="rounded-xl border border-brand/30 bg-brand/5 p-4">
            <span className="text-xs font-medium text-brand">{t.netMonthly}</span>
            <div className="mt-1 flex items-center justify-between gap-2">
              <output className="text-2xl font-semibold tracking-tight">
                {formatNumber(result.netMonthly, locale, 2)} {result.currency}
              </output>
              <CopyButton value={result.netMonthly.toFixed(2)} size="sm" />
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {formatNumber(netPct, locale, 1)}% {t.ofGross}
            </p>
          </div>

          <div className="rounded-xl border bg-card p-4">
            <span className="text-xs text-muted-foreground">{t.totalDeductions}</span>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-destructive">
              −{formatNumber(result.totalDeductions, locale, 2)} {result.currency}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {formatNumber(result.effectiveDiscountPct, locale, 2)}% {t.effectiveRate}
            </p>
          </div>

          <div className="rounded-xl border bg-card p-4">
            <span className="text-xs text-muted-foreground">{t.annualTotal}</span>
            <p className="mt-1 text-2xl font-semibold tracking-tight">
              {formatNumber(result.annualNet, locale, 2)} {result.currency}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              +{formatNumber(result.annualBonuses, locale, 2)} ({result.bonusBreakdownLabel})
            </p>
          </div>
        </div>

        {/* Visual Split Bar */}
        <section className="grid gap-2 rounded-xl border bg-card p-4">
          <svg viewBox="0 0 100 5" preserveAspectRatio="none" className="h-3 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
            <rect x="0" y="0" width={netPct} height="5" fill="var(--chart-1)" />
            <rect x={netPct} y="0" width={100 - netPct} height="5" fill="var(--brand)" />
          </svg>
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-[var(--chart-1)]" />
              {t.netMonthly}: {formatNumber(netPct, locale, 1)}%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-brand" />
              {t.totalDeductions}: {formatNumber(100 - netPct, locale, 1)}%
            </span>
          </div>
        </section>

        {/* Breakdown Table */}
        <div className="overflow-auto rounded-xl border bg-card">
          <table className="w-full border-collapse text-sm tabular-nums">
            <thead className="bg-muted/80">
              <tr>
                <th className="border-b px-3.5 py-2.5 text-left font-semibold">{t.colItem}</th>
                <th className="border-b px-3.5 py-2.5 text-right font-semibold">{t.colMonthly}</th>
                <th className="border-b px-3.5 py-2.5 text-right font-semibold">{t.colAnnual}</th>
                <th className="border-b px-3.5 py-2.5 text-right font-semibold">%</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b">
                <td className="px-3.5 py-2 font-medium">{t.grossLabel}</td>
                <td className="px-3.5 py-2 text-right">{formatNumber(result.grossMonthly, locale, 2)}</td>
                <td className="px-3.5 py-2 text-right">{formatNumber(result.grossMonthly * 12, locale, 2)}</td>
                <td className="px-3.5 py-2 text-right text-muted-foreground">100 %</td>
              </tr>
              {result.deductions.map((d) => (
                <tr key={d.key} className="border-b text-destructive/90">
                  <td className="px-3.5 py-2">{d.key}</td>
                  <td className="px-3.5 py-2 text-right">−{formatNumber(d.amount, locale, 2)}</td>
                  <td className="px-3.5 py-2 text-right">−{formatNumber(d.amount * 12, locale, 2)}</td>
                  <td className="px-3.5 py-2 text-right">{formatNumber(d.pct, locale, 2)} %</td>
                </tr>
              ))}
              <tr className="border-b bg-muted/25 font-semibold">
                <td className="px-3.5 py-2.5">{t.netMonthly}</td>
                <td className="px-3.5 py-2.5 text-right">{formatNumber(result.netMonthly, locale, 2)}</td>
                <td className="px-3.5 py-2.5 text-right">{formatNumber(result.netMonthly * 12, locale, 2)}</td>
                <td className="px-3.5 py-2.5 text-right">{formatNumber(netPct, locale, 2)} %</td>
              </tr>
              <tr>
                <td className="px-3.5 py-2 text-emerald-700 dark:text-emerald-400">{result.bonusBreakdownLabel}</td>
                <td className="px-3.5 py-2 text-right text-muted-foreground">—</td>
                <td className="px-3.5 py-2 text-right font-medium text-emerald-700 dark:text-emerald-400">
                  +{formatNumber(result.annualBonuses, locale, 2)}
                </td>
                <td className="px-3.5 py-2 text-right text-muted-foreground">—</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">{t.disclaimer}</p>
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.inputsHeading}>
          <div className="grid gap-3">
            <div className="grid gap-1">
              <Label className="text-xs font-normal text-muted-foreground">
                {t.grossLabel} ({result.currency})
              </Label>
              <NumberField value={grossText} onChange={setGrossText} className="w-full text-left text-base font-medium" />
            </div>

            {country === "PE" && (
              <>
                <div className="grid gap-1">
                  <Label className="text-xs font-normal text-muted-foreground">{t.pensionRegime}</Label>
                  <SegmentedControl
                    aria-label={t.pensionRegime}
                    value={pePension}
                    onValueChange={setPePension}
                    options={[
                      { value: "afp", label: "AFP" },
                      { value: "onp", label: "ONP (13%)" },
                    ]}
                  />
                </div>
                {pePension === "afp" && (
                  <div className="grid gap-1">
                    <Label className="text-xs font-normal text-muted-foreground">{t.afpPctLabel}</Label>
                    <NumberField value={peAfpText} onChange={setPeAfpText} className="w-28" />
                  </div>
                )}
              </>
            )}

            {country === "MX" && (
              <div className="grid gap-1">
                <Label className="text-xs font-normal text-muted-foreground">{t.aguinaldoDaysLabel}</Label>
                <NumberField inputMode="numeric" value={mxDaysText} onChange={setMxDaysText} className="w-24" />
              </div>
            )}
          </div>
        </PanelGroup>

        <PanelResult>
          <Button
            size="lg"
            className="w-full"
            onClick={() => {
              const bytes = salaryToXlsx(result, headers);
              saveBlob(
                new Blob([bytes.slice()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
                `sueldo-neto-${country}.xlsx`,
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
              saveBlob(new Blob([`\uFEFF${salaryToCsv(result, headers)}`], { type: "text/csv;charset=utf-8" }), `sueldo-neto-${country}.csv`);
            }}
          >
            <DownloadIcon />
            CSV
          </Button>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
