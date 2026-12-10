import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { ChevronRightIcon, DownloadIcon, FileSpreadsheetIcon } from "~/components/icons";
import { LinkButton } from "~/components/link-button";
import { NumberField } from "~/components/number-field";
import { useToday } from "~/components/pay-result";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { CountrySelect } from "~/components/country-select";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { visitorCountry } from "~/lib/country";
import { saveBlob } from "~/lib/download";
import { useLinkState } from "~/lib/link-state";
import { formatMoney, formatPercent, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { countries, linkFields, linkValues, type Salary, salaryFrom, shares, startingSalaries, startingSalary } from "./link";
import {
  bonusOf,
  calculateSalary,
  childShares,
  type CountrySalaryCode,
  mexicoAguinaldoDays,
  peruAfpRate,
  type SalaryDeductionItem,
  type SalaryNote,
  salaryToCsv,
  salaryToXlsx,
  yearlyAmount,
  yearlyNetSalary,
} from "./logic";

function fallbackCountry(lang: Lang): CountrySalaryCode {
  return lang === "pt" ? "BR" : "PE";
}

function detectedCountry(lang: Lang): CountrySalaryCode {
  const visitor = visitorCountry();
  return countries.find((country) => country === visitor) ?? fallbackCountry(lang);
}

function Amount({ value, locale }: { value: number; locale: string }) {
  const sign = Math.sign(Math.round(value * 100));
  const tone = sign > 0 ? "text-destructive" : sign < 0 ? "text-success" : "text-muted-foreground";
  return (
    <td className={`px-4 py-2.5 text-right whitespace-nowrap ${tone}`}>
      {sign > 0 ? "−" : sign < 0 ? "+" : ""}
      {formatMoney(Math.abs(value), locale)}
    </td>
  );
}

export default function SalaryCalculator({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["salary-calculator"];
  const t = texts.ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const today = useToday();
  const detected = useBrowserValue(() => detectedCountry(lang), fallbackCountry(lang));
  const [chosen, setChosen] = useState<CountrySalaryCode | null>(null);
  const country = chosen ?? detected;
  const [forms, setForms] = useState(startingSalaries);
  const form = forms[country];
  const set = (change: Partial<Salary>) => setForms((current) => ({ ...current, [country]: { ...current[country], ...change } }));
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues(form),
    defaults: linkValues(startingSalary(detected)),
    apply: (found) => {
      const linked = found.country ?? detectedCountry(lang);
      setChosen(found.country ?? null);
      setForms({ ...startingSalaries, [linked]: salaryFrom(found, linked) });
    },
  });

  const read = (s: string, fallback = 0) => parseNumber(s, locale) ?? fallback;
  const result = useMemo(
    () =>
      calculateSalary({
        country,
        grossMonthly: read(form.gross, 0),
        date: today,
        pePension: form.pension,
        peAfpPct: read(form.afp, peruAfpRate),
        mxAguinaldoDays: read(form.days, mexicoAguinaldoDays),
        spouse: form.spouse,
        children: read(form.children),
        disabledChildren: read(form.disabled),
        uyChildShare: childShares[form.share],
        uyOtherDeductions: read(form.other),
        ecDependents: read(form.dependents),
        ecExpenses: read(form.expenses),
        ecDisability: form.disability,
      }),
    [country, form, today, locale],
  );
  const months = useMemo(() => new Intl.DateTimeFormat(lang, { month: "long", year: "numeric", timeZone: "UTC" }), [lang]);
  const monthNames = useMemo(() => new Intl.DateTimeFormat(lang, { month: "long", timeZone: "UTC" }), [lang]);

  const netPct = result.grossMonthly > 0 ? Math.max(0, Math.min(100, (result.netMonthly / result.grossMonthly) * 100)) : 0;
  const headers = { item: t.colItem, monthly: t.colMonthly, annual: t.colAnnual, pct: "%" };
  const countryItems = countries.map((code) => ({ value: code, label: t.countries[code] }));
  const money = (value: number) => `${formatMoney(value, locale)} ${result.currency}`;
  const label = (item: SalaryDeductionItem) => (item.rate === undefined ? item.key : `${item.key} (${formatPercent(item.rate, locale)})`);
  const exclusions: Partial<Record<CountrySalaryCode, string>> = t.notes.exclusions;
  const grossLabel = country === "UY" ? t.uruguay.gross : t.grossLabel;
  const bonus = bonusOf(result);
  const hasChildren = read(form.children) + read(form.disabled) > 0;
  const extras = (form.spouse ? 1 : 0) + (read(form.other) > 0 ? 1 : 0);

  function noteText(note: SalaryNote) {
    switch (note.kind) {
      case "minimumBase":
      case "maximumBase":
      case "pensionCap":
      case "expensesCap":
        return t.notes[note.kind](money(note.amount));
      case "withholding":
      case "refund":
        return t.notes[note.kind](months.format(new Date(`${note.period}T00:00:00Z`)));
      case "installments":
        return t.notes.installments(note.count, monthNames.format(new Date(`${note.from}T00:00:00Z`)), note.year);
      case "exclusions":
        return exclusions[result.country] ?? "";
    }
  }

  const notes = (result.notes ?? []).map(noteText).filter((note) => note !== "");

  const childrenFields = (
    <div className="grid grid-cols-2 gap-4">
      <div className="grid content-end gap-2">
        <Label htmlFor={`${id}-children`} className="leading-snug">
          {t.children}
        </Label>
        <NumberField id={`${id}-children`} inputMode="numeric" value={form.children} onChange={(children) => set({ children })} className="w-full text-left" />
      </div>
      <div className="grid content-end gap-2">
        <Label htmlFor={`${id}-disabled`} className="leading-snug">
          {t.disabledChildren}
        </Label>
        <NumberField id={`${id}-disabled`} inputMode="numeric" value={form.disabled} onChange={(disabled) => set({ disabled })} className="w-full text-left" />
      </div>
    </div>
  );

  return (
    <div className="grid gap-10">
      <div className="grid gap-10 md:grid-cols-2 md:gap-12">
        <div className="grid content-start gap-6">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-country`}>{t.inputsHeading}</Label>
            <CountrySelect id={`${id}-country`} value={country} options={countryItems} onChange={setChosen} />
          </div>

          <div className="grid gap-2">
            <Label htmlFor={`${id}-gross`}>
              {grossLabel} ({result.currency})
            </Label>
            <NumberField id={`${id}-gross`} value={form.gross} onChange={(gross) => set({ gross })} className="w-full text-left" />
          </div>

          {country === "PE" && (
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8.5rem] sm:items-end">
              <div className="grid gap-2">
                <Label>{t.pensionRegime}</Label>
                <SegmentedControl
                  aria-label={t.pensionRegime}
                  value={form.pension}
                  onValueChange={(pension) => set({ pension })}
                  className="w-full"
                  options={[
                    { value: "afp", label: "AFP" },
                    { value: "onp", label: "ONP (13%)" },
                  ]}
                />
              </div>
              {form.pension === "afp" && (
                <div className="grid gap-2">
                  <Label htmlFor={`${id}-afp`} className="truncate">{t.afpPctLabel}</Label>
                  <div className="relative">
                    <NumberField id={`${id}-afp`} value={form.afp} onChange={(afp) => set({ afp })} className="w-full pr-8 text-left" />
                    <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">%</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {country === "MX" && (
            <div className="grid gap-2">
              <Label htmlFor={`${id}-mx`}>{t.aguinaldoDaysLabel}</Label>
              <NumberField id={`${id}-mx`} inputMode="numeric" value={form.days} onChange={(days) => set({ days })} className="w-28" />
            </div>
          )}

          {country === "AR" && (
            <fieldset className="grid min-w-0 gap-4" aria-describedby={`${id}-family-hint`}>
              <legend className="mb-2 text-sm font-medium">{t.family}</legend>
              <p id={`${id}-family-hint`} className="text-sm text-pretty text-muted-foreground">
                {t.argentina.hint}
              </p>
              <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
                <Checkbox className="mt-0.5" checked={form.spouse} onCheckedChange={(checked) => set({ spouse: checked === true })} />
                {t.argentina.spouse}
              </Label>
              {childrenFields}
            </fieldset>
          )}

          {country === "UY" && (
            <fieldset className="grid min-w-0 gap-4" aria-describedby={`${id}-family-hint`}>
              <legend className="mb-2 text-sm font-medium">{t.family}</legend>
              <p id={`${id}-family-hint`} className="text-sm text-pretty text-muted-foreground">
                {t.uruguay.hint}
              </p>
              {childrenFields}
              {hasChildren && (
                <div className="grid gap-2">
                  <Label>{t.uruguay.share}</Label>
                  <SegmentedControl
                    aria-label={t.uruguay.share}
                    value={form.share}
                    onValueChange={(share) => set({ share })}
                    className="w-full"
                    options={shares.map((share) => ({ value: share, label: t.uruguay.shares[share] }))}
                  />
                  <p className="text-sm text-pretty text-muted-foreground">{t.uruguay.shareHint}</p>
                </div>
              )}
              <details className="group border-t pt-4">
                <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-foreground/90 select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
                  <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-90" />
                  <span className="truncate">{t.uruguay.more}</span>
                  {extras > 0 && <span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground tabular-nums">{extras}</span>}
                </summary>
                <div className="mt-4 grid gap-4">
                  <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
                    <Checkbox className="mt-0.5" checked={form.spouse} onCheckedChange={(checked) => set({ spouse: checked === true })} />
                    {t.uruguay.spouse}
                  </Label>
                  <div className="grid gap-2">
                    <Label htmlFor={`${id}-other`} className="leading-snug">
                      {t.uruguay.other}
                    </Label>
                    <NumberField id={`${id}-other`} value={form.other} onChange={(other) => set({ other })} className="w-full text-left" />
                  </div>
                </div>
              </details>
            </fieldset>
          )}

          {country === "EC" && (
            <div className="grid gap-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="grid content-end gap-2">
                  <Label htmlFor={`${id}-dependents`} className="leading-snug">
                    {t.ecuador.dependents}
                  </Label>
                  <NumberField
                    id={`${id}-dependents`}
                    inputMode="numeric"
                    value={form.dependents}
                    onChange={(dependents) => set({ dependents })}
                    className="w-full text-left"
                  />
                </div>
                <div className="grid content-end gap-2">
                  <Label htmlFor={`${id}-expenses`} className="leading-snug">
                    {t.ecuador.expenses} ({result.currency})
                  </Label>
                  <NumberField id={`${id}-expenses`} value={form.expenses} onChange={(expenses) => set({ expenses })} className="w-full text-left" />
                </div>
              </div>
              <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
                <Checkbox className="mt-0.5" checked={form.disability} onCheckedChange={(checked) => set({ disability: checked === true })} />
                {t.ecuador.disability}
              </Label>
            </div>
          )}

          <p className="text-xs text-pretty text-muted-foreground">{t.disclaimer}</p>
        </div>

        <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
            <div className="grid min-w-0 gap-1">
              <span className="text-sm text-muted-foreground">{t.netMonthly}</span>
              <output className="text-4xl font-semibold tracking-tight break-all tabular-nums">
                {formatMoney(result.netMonthly, locale)}{" "}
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
              <span>{formatPercent(netPct, locale, 1)} {t.ofGross}</span>
              <span>{formatPercent(result.effectiveDiscountPct, locale, 1)} {t.effectiveRate}</span>
            </div>
          </div>

          <dl className="grid gap-2.5 border-t pt-4 text-sm tabular-nums">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted-foreground">{grossLabel}</dt>
              <dd className="font-medium">{formatMoney(result.grossMonthly, locale)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted-foreground">{t.totalDeductions}</dt>
              <dd className="font-medium text-destructive">−{formatMoney(result.totalDeductions, locale)}</dd>
            </div>
            {bonus && (
              <div className="flex items-baseline justify-between gap-4 border-t pt-2.5">
                <dt className="text-muted-foreground">{bonus.label}</dt>
                <dd className="font-medium text-success">+{formatMoney(bonus.amount, locale)}</dd>
              </div>
            )}
            <div className={bonus ? "flex items-baseline justify-between gap-4 font-semibold" : "flex items-baseline justify-between gap-4 border-t pt-2.5 font-semibold"}>
              <dt>{t.annualTotal}</dt>
              <dd>{formatMoney(result.annualNet, locale)} {result.currency}</dd>
            </div>
          </dl>

          {notes.length > 0 && (
            <div className="grid gap-2 border-t pt-4 text-sm text-pretty text-muted-foreground">
              {notes.map((note) => (
                <p key={note}>{note}</p>
              ))}
            </div>
          )}
        </div>
      </div>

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
                <th scope="col" className="hidden px-4 py-2.5 text-right font-medium sm:table-cell">%</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              <tr>
                <td className="px-4 py-2.5 font-medium">{grossLabel}</td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap">{formatMoney(result.grossMonthly, locale)}</td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap">{formatMoney(result.grossMonthly * 12, locale)}</td>
                <td className="hidden px-4 py-2.5 text-right whitespace-nowrap text-muted-foreground sm:table-cell">{formatPercent(100, locale)}</td>
              </tr>
              {result.deductions.map((d) => (
                <tr key={d.key}>
                  <td className="px-4 py-2.5 text-muted-foreground">{label(d)}</td>
                  <Amount value={d.amount} locale={locale} />
                  <Amount value={yearlyAmount(d)} locale={locale} />
                  <td className="hidden px-4 py-2.5 text-right whitespace-nowrap text-muted-foreground sm:table-cell">{formatPercent(d.pct, locale)}</td>
                </tr>
              ))}
              <tr className="bg-muted/30 font-semibold">
                <td className="px-4 py-2.5">{t.netMonthly}</td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap">{formatMoney(result.netMonthly, locale)}</td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap">{formatMoney(yearlyNetSalary(result), locale)}</td>
                <td className="hidden px-4 py-2.5 text-right whitespace-nowrap sm:table-cell">{formatPercent(netPct, locale)}</td>
              </tr>
              {bonus && (
                <tr>
                  <td className="px-4 py-2.5 text-success">{bonus.label}</td>
                  <td className="px-4 py-2.5 text-right text-muted-foreground">—</td>
                  <td className="px-4 py-2.5 text-right font-medium whitespace-nowrap text-success">+{formatMoney(bonus.amount, locale)}</td>
                  <td className="hidden px-4 py-2.5 text-right text-muted-foreground sm:table-cell">—</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
