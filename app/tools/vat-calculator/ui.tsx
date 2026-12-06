import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { NumberField } from "~/components/number-field";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useLanguagesValue } from "~/lib/browser";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import {
  calculateVat,
  countries,
  countryFromLanguages,
  countryNames,
  genericTax,
  type Mode,
  rateOnSubtotal,
  readAmount,
  readRate,
  type Region,
  vat,
} from "./logic";

const modes: Mode[] = ["add", "remove"];

type Texts = {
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

const texts: Record<Lang, Texts> = {
  es: {
    mode: "Cálculo",
    modes: { add: (tax) => `Agregar ${tax}`, remove: (tax) => `Quitar ${tax}` },
    amount: { add: (tax) => `Monto sin ${tax}`, remove: (tax) => `Monto con ${tax}` },
    country: "País",
    other: "Otro país",
    rate: "Tasa",
    subtotal: "Subtotal",
    total: "Total",
    invalidAmount: (example) => `Escribe el monto en números, por ejemplo ${example}.`,
    invalidRate: "Escribe una tasa de 0 a 99 %.",
    inPrice: (tax, rate, onSubtotal) =>
      `En Bolivia el ${tax} va dentro del precio: es el ${rate} % del total, o sea el ${onSubtotal} % del subtotal.`,
  },
  pt: {
    mode: "Cálculo",
    modes: { add: (tax) => `Adicionar ${tax}`, remove: (tax) => `Retirar ${tax}` },
    amount: { add: (tax) => `Valor sem ${tax}`, remove: (tax) => `Valor com ${tax}` },
    country: "País",
    other: "Outro país",
    rate: "Taxa",
    subtotal: "Subtotal",
    total: "Total",
    invalidAmount: (example) => `Digite o valor em números, por exemplo ${example}.`,
    invalidRate: "Digite uma taxa de 0 a 99 %.",
    inPrice: (tax, rate, onSubtotal) =>
      `Na Bolívia o ${tax} faz parte do preço: é ${rate} % do total, ou seja ${onSubtotal} % do subtotal.`,
  },
  en: {
    mode: "Calculation",
    modes: { add: (tax) => `Add ${tax}`, remove: (tax) => `Remove ${tax}` },
    amount: { add: (tax) => `Amount before ${tax}`, remove: (tax) => `Amount with ${tax}` },
    country: "Country",
    other: "Other country",
    rate: "Rate",
    subtotal: "Subtotal",
    total: "Total",
    invalidAmount: (example) => `Type the amount in numbers, like ${example}.`,
    invalidRate: "Type a rate from 0 to 99 %.",
    inPrice: (tax, rate, onSubtotal) =>
      `In Bolivia ${tax} is part of the price: it is ${rate} % of the total, or ${onSubtotal} % of the subtotal.`,
  },
};

export default function VatCalculator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const detected = useLanguagesValue((languages) => countryFromLanguages(languages, lang), countryFromLanguages([], lang));
  const [chosen, setChosen] = useState<Region | null>(null);
  const [mode, setMode] = useState<Mode>("add");
  const [amountText, setAmountText] = useState<string | null>(null);
  const [rateText, setRateText] = useState<string | null>(null);

  const region = chosen ?? detected;
  const preset = region === "other" ? null : vat[region];
  const tax = preset?.tax ?? genericTax[lang];
  const show = (value: number) => formatNumber(value, locale);
  const money = (cents: number) =>
    (cents / 100).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const amountShown = amountText ?? show(1000);
  const rateShown = rateText ?? (preset ? show(preset.rate) : "");
  const amount = readAmount(amountShown, locale);
  const rate = readRate(rateShown, locale);
  const inPrice = preset?.inPrice ?? false;
  const result =
    amount.kind === "value" && rate.kind === "value" ? calculateVat(amount.value, rate.value, mode, inPrice) : null;
  const rateProblem = rate.kind !== "value";
  const amountProblem = amount.kind === "invalid";
  const problem = amountProblem ? t.invalidAmount(money(125_050)) : rateProblem ? t.invalidRate : null;
  const main = result ? (mode === "add" ? result.total : result.subtotal) : null;

  const items = useMemo<{ value: Region; label: string }[]>(() => {
    const named = countries
      .map((country) => ({
        value: country,
        label: `${countryNames[lang][country]} (${vat[country].tax} ${formatNumber(vat[country].rate, locale)} %)`,
      }))
      .sort((a, b) => a.label.localeCompare(b.label, lang));
    return [...named, { value: "other", label: t.other }];
  }, [lang, locale, t]);

  function choose(next: Region) {
    setChosen(next);
    setRateText(next === "other" ? rateShown : null);
  }

  const rows =
    result && rate.kind === "value"
      ? [
          { label: t.subtotal, value: result.subtotal },
          { label: `${tax} (${show(rate.value)} %)`, value: result.tax },
          { label: t.total, value: result.total },
        ]
      : [];

  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-12">
      <div className="grid content-start gap-6">
        <SegmentedControl
          aria-label={t.mode}
          value={mode}
          onValueChange={setMode}
          options={modes.map((value) => ({ value, label: t.modes[value](tax) }))}
        />
        <div className="grid gap-2">
          <Label htmlFor={`${id}-amount`}>{t.amount[mode](tax)}</Label>
          <NumberField
            id={`${id}-amount`}
            value={amountShown}
            onChange={setAmountText}
            aria-invalid={amountProblem || undefined}
            aria-describedby={amountProblem ? `${id}-problem` : undefined}
            className="w-full text-left"
          />
        </div>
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
          <div className="grid gap-2">
            <Label htmlFor={`${id}-rate`}>{t.rate}</Label>
            <div className="flex items-center gap-2">
              <NumberField
                id={`${id}-rate`}
                value={rateShown}
                onChange={setRateText}
                aria-invalid={rateProblem || undefined}
                aria-describedby={rateProblem ? `${id}-problem` : undefined}
                className="w-20"
              />
              <span className="text-muted-foreground">%</span>
            </div>
          </div>
        </div>
        {inPrice && rate.kind === "value" && (
          <p className="text-sm text-pretty text-muted-foreground">
            {t.inPrice(tax, show(rate.value), show(rateOnSubtotal(rate.value)))}
          </p>
        )}
      </div>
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
            <CopyButton lang={lang} value={main === null ? "" : money(main)} />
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
    </div>
  );
}
