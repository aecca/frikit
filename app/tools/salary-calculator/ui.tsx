import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { DownloadIcon, FileSpreadsheetIcon } from "~/components/icons";
import { LinkButton } from "~/components/link-button";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { useLinkState } from "~/lib/link-state";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { countries, linkFields, linkValues, salaryFrom, startingSalary } from "./link";
import {
  calculateSalary,
  type CountrySalaryCode,
  countrySalaryDefaults,
  mexicoAguinaldoDays,
  peruAfpRate,
  salaryToCsv,
  salaryToXlsx,
} from "./logic";

export default function SalaryCalculator({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["salary-calculator"];
  const t = texts.ui;
  const id = useId();
  const locale = useNumberLocale(lang);

  const initialCountry: CountrySalaryCode = lang === "pt" ? "BR" : "PE";
  const [country, setCountry] = useState<CountrySalaryCode>(initialCountry);
  const [grossText, setGrossText] = useState(String(countrySalaryDefaults[initialCountry].sampleGross));
  const [pePension, setPePension] = useState<"afp" | "onp">("afp");
  const [peAfpText, setPeAfpText] = useState(String(peruAfpRate));
  const [mxDaysText, setMxDaysText] = useState(String(mexicoAguinaldoDays));
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues({ country, gross: grossText, pension: pePension, afp: peAfpText, days: mxDaysText }),
    defaults: linkValues(startingSalary(initialCountry)),
    apply: (found) => {
      const salary = salaryFrom(found, initialCountry);
      setCountry(salary.country);
      setGrossText(salary.gross);
      setPePension(salary.pension);
      setPeAfpText(salary.afp);
      setMxDaysText(salary.days);
    },
  });

  const read = (s: string, fallback = 0) => parseNumber(s, locale) ?? fallback;
  const result = useMemo(
    () =>
      calculateSalary({
        country,
        grossMonthly: read(grossText, 0),
        pePension,
        peAfpPct: read(peAfpText, peruAfpRate),
        mxAguinaldoDays: read(mxDaysText, mexicoAguinaldoDays),
      }),
    [country, grossText, pePension, peAfpText, mxDaysText, locale],
  );

  const netPct = result.grossMonthly > 0 ? Math.max(0, Math.min(100, (result.netMonthly / result.grossMonthly) * 100)) : 0;
  const headers = { item: t.colItem, monthly: t.colMonthly, annual: t.colAnnual, pct: "%" };
  const countryItems = countries.map((code) => ({ value: code, label: countrySalaryDefaults[code].label }));

  function pickCountry(next: CountrySalaryCode) {
    setCountry(next);
    setGrossText(String(countrySalaryDefaults[next].sampleGross));
  }

  return (
    <div className="grid gap-10">
      <div className="grid gap-10 md:grid-cols-2 md:gap-12">
        {/* Left: Calm Inputs */}
        <div className="grid content-start gap-6">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-country`}>{t.inputsHeading}</Label>
            <Select items={countryItems} value={country} onValueChange={(v) => v && pickCountry(v as CountrySalaryCode)}>
              <SelectTrigger id={`${id}-country`} className="w-full [contain:inline-size]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {countryItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2">
            <Label htmlFor={`${id}-gross`}>
              {t.grossLabel} ({result.currency})
            </Label>
            <NumberField id={`${id}-gross`} value={grossText} onChange={setGrossText} className="w-full text-left" />
          </div>

          {country === "PE" && (
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8.5rem] sm:items-end">
              <div className="grid gap-2">
                <Label>{t.pensionRegime}</Label>
                <SegmentedControl
                  aria-label={t.pensionRegime}
                  value={pePension}
                  onValueChange={setPePension}
                  className="w-full"
                  options={[
                    { value: "afp", label: "AFP" },
                    { value: "onp", label: "ONP (13%)" },
                  ]}
                />
              </div>
              {pePension === "afp" && (
                <div className="grid gap-2">
                  <Label htmlFor={`${id}-afp`} className="truncate">{t.afpPctLabel}</Label>
                  <div className="relative">
                    <NumberField id={`${id}-afp`} value={peAfpText} onChange={setPeAfpText} className="w-full pr-8 text-left" />
                    <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">%</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {country === "MX" && (
            <div className="grid gap-2">
              <Label htmlFor={`${id}-mx`}>{t.aguinaldoDaysLabel}</Label>
              <NumberField id={`${id}-mx`} inputMode="numeric" value={mxDaysText} onChange={setMxDaysText} className="w-28" />
            </div>
          )}

          <p className="text-xs text-pretty text-muted-foreground">{t.disclaimer}</p>
        </div>

        {/* Right: Single Calm Summary Card */}
        <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
            <div className="grid min-w-0 gap-1">
              <span className="text-sm text-muted-foreground">{t.netMonthly}</span>
              <output className="text-4xl font-semibold tracking-tight break-all tabular-nums">
                {formatNumber(result.netMonthly, locale, 2)}{" "}
                <span className="text-2xl font-normal text-muted-foreground">{result.currency}</span>
              </output>
            </div>
            <div className="flex flex-wrap gap-2">
              <CopyButton value={result.netMonthly.toFixed(2)} />
              <LinkButton link={link} />
            </div>
          </div>

          <div className="grid gap-1.5">
            <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
              <rect x="0" y="0" width={netPct} height="4" fill="var(--chart-1)" />
              <rect x={netPct} y="0" width={100 - netPct} height="4" fill="var(--brand)" />
            </svg>
            <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground tabular-nums">
              <span>{formatNumber(netPct, locale, 1)}% {t.ofGross}</span>
              <span>{formatNumber(result.effectiveDiscountPct, locale, 1)}% {t.effectiveRate}</span>
            </div>
          </div>

          <dl className="grid gap-2.5 border-t pt-4 text-sm tabular-nums">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted-foreground">{t.grossLabel}</dt>
              <dd className="font-medium">{formatNumber(result.grossMonthly, locale, 2)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted-foreground">{t.totalDeductions}</dt>
              <dd className="font-medium text-destructive">−{formatNumber(result.totalDeductions, locale, 2)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 border-t pt-2.5">
              <dt className="text-muted-foreground">{result.bonusBreakdownLabel}</dt>
              <dd className="font-medium text-success">+{formatNumber(result.annualBonuses, locale, 2)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 font-semibold">
              <dt>{t.annualTotal}</dt>
              <dd>{formatNumber(result.annualNet, locale, 2)} {result.currency}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Breakdown Table */}
      <section aria-labelledby={`${id}-table`} className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id={`${id}-table`} className="text-lg font-semibold tracking-tight">{t.colItem}</h2>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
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
              onClick={() => {
                saveBlob(new Blob([`\uFEFF${salaryToCsv(result, headers)}`], { type: "text/csv;charset=utf-8" }), `sueldo-neto-${country}.csv`);
              }}
            >
              <DownloadIcon />
              CSV
            </Button>
          </div>
        </div>

        <div tabIndex={0} role="region" aria-labelledby={`${id}-table`} className="overflow-auto rounded-xl border bg-card">
          <table className="w-full text-sm tabular-nums">
            <thead className="border-b bg-card text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-2.5 text-left font-medium">{t.colItem}</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">{t.colMonthly}</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">{t.colAnnual}</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">%</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              <tr>
                <td className="px-4 py-2.5 font-medium">{t.grossLabel}</td>
                <td className="px-4 py-2.5 text-right">{formatNumber(result.grossMonthly, locale, 2)}</td>
                <td className="px-4 py-2.5 text-right">{formatNumber(result.grossMonthly * 12, locale, 2)}</td>
                <td className="px-4 py-2.5 text-right text-muted-foreground">100 %</td>
              </tr>
              {result.deductions.map((d) => {
                const owed = Math.round(d.amount * 100) !== 0;
                const cell = owed ? "px-4 py-2.5 text-right text-destructive" : "px-4 py-2.5 text-right text-muted-foreground";
                const sign = owed ? "−" : "";
                return (
                  <tr key={d.key}>
                    <td className="px-4 py-2.5 text-muted-foreground">{d.key}</td>
                    <td className={cell}>
                      {sign}
                      {formatNumber(d.amount, locale, 2)}
                    </td>
                    <td className={cell}>
                      {sign}
                      {formatNumber(d.amount * 12, locale, 2)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-muted-foreground">{formatNumber(d.pct, locale, 2)} %</td>
                  </tr>
                );
              })}
              <tr className="bg-muted/30 font-semibold">
                <td className="px-4 py-2.5">{t.netMonthly}</td>
                <td className="px-4 py-2.5 text-right">{formatNumber(result.netMonthly, locale, 2)}</td>
                <td className="px-4 py-2.5 text-right">{formatNumber(result.netMonthly * 12, locale, 2)}</td>
                <td className="px-4 py-2.5 text-right">{formatNumber(netPct, locale, 2)} %</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 text-success">{result.bonusBreakdownLabel}</td>
                <td className="px-4 py-2.5 text-right text-muted-foreground">—</td>
                <td className="px-4 py-2.5 text-right font-medium text-success">
                  +{formatNumber(result.annualBonuses, locale, 2)}
                </td>
                <td className="px-4 py-2.5 text-right text-muted-foreground">—</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
