import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { LinkButton } from "~/components/link-button";
import { NumberField } from "~/components/number-field";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { useLanguagesValue } from "~/lib/browser";
import { withVisitorRegion } from "~/lib/country";
import { useLinkState } from "~/lib/link-state";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { linkFields, modes } from "./link";
import {
  calculateVat,
  countries,
  countryFromLanguages,
  type Mode,
  rateOnSubtotal,
  type Reading,
  readAmount,
  readRate,
  type Region,
  vat,
} from "./logic";

export type Texts = {
  mode: string;
  modes: Record<Mode, (tax: string) => string>;
  amount: Record<Mode, (tax: string) => string>;
  country: string;
  other: string;
  rate: string;
  subtotal: string;
  total: string;
  invalidAmount: (example: string) => string;
  invalidRate: string;
  inPrice: (tax: string, rate: string, onSubtotal: string) => string;
};

type FieldProps = { id: string; label: string; value: string; invalid: boolean; onChange: (value: string) => void };

function AmountField({ id, label, value, invalid, onChange }: FieldProps) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={`${id}-amount`}>{label}</Label>
      <NumberField
        id={`${id}-amount`}
        value={value}
        onChange={onChange}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-problem` : undefined}
        className="w-full text-left"
      />
    </div>
  );
}

function RateField({ id, label, value, invalid, onChange }: FieldProps) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={`${id}-rate`}>{label}</Label>
      <div className="flex items-center gap-2">
        <NumberField
          id={`${id}-rate`}
          value={value}
          onChange={onChange}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-problem` : undefined}
          className="w-20"
        />
        <span className="text-muted-foreground">%</span>
      </div>
    </div>
  );
}

function Summary({
  id,
  mode,
  tax,
  amount,
  rate,
  inPrice,
  locale,
  link,
}: {
  id: string;
  mode: Mode;
  tax: string;
  amount: Reading<number>;
  rate: Reading<number>;
  inPrice: boolean;
  locale: string;
  link: string;
}) {
  const t = useMessages().tools["vat-calculator"].ui;
  const amounts = useMemo(() => new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), [locale]);
  const money = (cents: number) => amounts.format(cents / 100);
  const result =
    amount.kind === "value" && rate.kind === "value" ? calculateVat(amount.value, rate.value, mode, inPrice) : null;
  const problem = amount.kind === "invalid" ? t.invalidAmount(money(125_050)) : rate.kind !== "value" ? t.invalidRate : null;
  const main = result ? (mode === "add" ? result.total : result.subtotal) : null;
  const rows =
    result && rate.kind === "value"
      ? [
          { label: t.subtotal, value: result.subtotal },
          { label: `${tax} (${formatNumber(rate.value, locale)} %)`, value: result.tax },
          { label: t.total, value: result.total },
        ]
      : [];

  return (
    <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
      <div className="grid gap-1">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="grid min-w-0 gap-1">
            <span className="text-sm text-muted-foreground">{mode === "add" ? t.total : t.subtotal}</span>
            <output
              htmlFor={`${id}-amount ${id}-country ${id}-rate`}
              aria-live="polite"
              className="text-4xl font-semibold tracking-tight break-all tabular-nums"
            >
              {main === null ? <span className="text-muted-foreground/60">—</span> : money(main)}
            </output>
          </div>
          <div className="flex flex-wrap gap-2">
            <CopyButton value={main === null ? "" : money(main)} />
            <LinkButton link={link} />
          </div>
        </div>
        {problem && (
          <p id={`${id}-problem`} className="mt-1 text-pretty text-destructive">
            {problem}
          </p>
        )}
      </div>
      {rows.length > 0 && (
        <dl className="grid gap-2.5 border-t pt-5">
          {rows.map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-4">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="font-medium tabular-nums">{money(row.value)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export default function VatCalculator({ lang }: { lang: Lang }) {
  const { ui: t, countries: names, genericTax } = useMessages().tools["vat-calculator"];
  const id = useId();
  const locale = useNumberLocale(lang);
  const detected = useLanguagesValue((languages) => countryFromLanguages(withVisitorRegion(languages), lang), countryFromLanguages([], lang));
  const [chosen, setChosen] = useState<Region | null>(null);
  const [mode, setMode] = useState<Mode>("add");
  const [amountText, setAmountText] = useState<string | null>(null);
  const [rateText, setRateText] = useState<string | null>(null);

  const region = chosen ?? detected;
  const preset = region === "other" ? null : vat[region];
  const tax = preset?.tax ?? genericTax;
  const show = (value: number) => formatNumber(value, locale);
  const amountShown = amountText ?? show(1000);
  const rateShown = rateText ?? (preset ? show(preset.rate) : "");
  const amount = readAmount(amountShown, locale);
  const rate = readRate(rateShown, locale);
  const inPrice = preset?.inPrice ?? false;
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: { mode, country: region, amount: amountShown, rate: rateShown },
    defaults: { mode: "add", country: detected, amount: show(1000), rate: show(vat[detected].rate) },
    apply: (found) => {
      setMode(found.mode ?? "add");
      setChosen(found.country ?? null);
      setAmountText(found.amount ?? null);
      setRateText(found.rate ?? null);
    },
  });

  const items = useMemo<{ value: Region; label: string }[]>(() => {
    const named = countries
      .map((country) => ({
        value: country,
        label: `${names[country]} (${vat[country].tax} ${formatNumber(vat[country].rate, locale)} %)`,
      }))
      .sort((a, b) => a.label.localeCompare(b.label, lang));
    return [...named, { value: "other", label: t.other }];
  }, [lang, locale, names, t]);

  function choose(next: Region) {
    setChosen(next);
    setRateText(next === "other" ? rateShown : null);
  }

  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-12">
      <div className="grid content-start gap-6">
        <SegmentedControl
          aria-label={t.mode}
          value={mode}
          onValueChange={setMode}
          options={modes.map((value) => ({ value, label: t.modes[value](tax) }))}
        />
        <AmountField
          id={id}
          label={t.amount[mode](tax)}
          value={amountShown}
          invalid={amount.kind === "invalid"}
          onChange={setAmountText}
        />
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="grid min-w-0 gap-2">
            <Label htmlFor={`${id}-country`}>{t.country}</Label>
            <Select items={items} value={region} onValueChange={(next) => next && choose(next)}>
              <SelectTrigger id={`${id}-country`} className="w-full [contain:inline-size]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {items.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <RateField id={id} label={t.rate} value={rateShown} invalid={rate.kind !== "value"} onChange={setRateText} />
        </div>
        {inPrice && rate.kind === "value" && (
          <p className="text-sm text-pretty text-muted-foreground">
            {t.inPrice(tax, show(rate.value), show(rateOnSubtotal(rate.value)))}
          </p>
        )}
      </div>
      <Summary id={id} mode={mode} tax={tax} amount={amount} rate={rate} inPrice={inPrice} locale={locale} link={link} />
    </div>
  );
}
