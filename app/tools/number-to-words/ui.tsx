import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { NumberField } from "~/components/number-field";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { useLanguagesValue } from "~/lib/browser";
import { withVisitorRegion } from "~/lib/country";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import {
  amountInWords,
  type Currency,
  currencies,
  currencyFromLanguages,
  formatAmount,
  type Money,
  type Problem,
  type Reading,
  readAmount,
  type Style,
  stylesFor,
} from "./logic";

export type Texts = {
  amount: string;
  currency: string;
  none: string;
  names: Record<Currency, string>;
  style: string;
  styles: Record<Style, string> | null;
  upper: string;
  problems: Record<Problem, (example: string) => string>;
};

function decimals(value: number, locale: string) {
  return value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function Result({
  id,
  words,
  reading,
  money,
  locale,
}: {
  id: string;
  words: string | null;
  reading: Reading;
  money: Money;
  locale: string;
}) {
  const t = useMessages().tools["number-to-words"].ui;
  const problem = reading.kind === "problem" ? reading.problem : null;
  return (
    <div className="grid gap-5 rounded-xl border bg-card p-5 sm:p-6">
      <output
        htmlFor={`${id}-amount ${id}-currency`}
        aria-live="polite"
        className="block text-2xl leading-snug font-semibold tracking-tight text-pretty break-words"
      >
        {words ?? <span className="text-muted-foreground/60">—</span>}
      </output>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p id={`${id}-detail`} className={problem ? "text-pretty text-destructive" : "text-muted-foreground tabular-nums"}>
          {problem
            ? t.problems[problem](decimals(problem === "range" ? 999_999_999_999.99 : 1250.5, locale))
            : reading.kind === "amount"
              ? formatAmount(reading.amount, money, locale)
              : null}
        </p>
        <CopyButton value={words ?? ""} />
      </div>
    </div>
  );
}

export default function NumberToWords({ lang }: { lang: Lang }) {
  const t = useMessages().tools["number-to-words"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const detected = useLanguagesValue((languages) => currencyFromLanguages(withVisitorRegion(languages), lang), currencyFromLanguages([], lang));
  const styles = stylesFor(lang);
  const styleLabels = t.styles;
  const [text, setText] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Money | null>(null);
  const [style, setStyle] = useState<Style>(styles[0]);
  const [capitals, setCapitals] = useState<Record<Style, boolean>>({ invoice: true, text: false });

  const money = chosen ?? detected;
  const shown = text ?? decimals(1250.5, locale);
  const reading = readAmount(shown, locale, money);
  const plain = reading.kind === "amount" ? amountInWords(reading.amount, money, lang, style) : null;
  const words = plain !== null && capitals[style] ? plain.toLocaleUpperCase(lang) : plain;
  const problem = reading.kind === "problem" ? reading.problem : null;

  const items = useMemo<{ value: Money; label: string }[]>(() => {
    const named = currencies
      .map((code) => ({ value: code, label: `${t.names[code]} (${code})` }))
      .sort((a, b) => a.label.localeCompare(b.label, lang));
    return [...named, { value: "none", label: t.none }];
  }, [t, lang]);

  return (
    <div className="grid max-w-3xl gap-8">
      <div className="grid gap-6">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-amount`}>{t.amount}</Label>
            <NumberField
              id={`${id}-amount`}
              value={shown}
              onChange={setText}
              aria-invalid={problem !== null || undefined}
              aria-describedby={problem ? `${id}-detail` : undefined}
              className="w-full text-left"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-currency`}>{t.currency}</Label>
            <Select items={items} value={money} onValueChange={(next) => next && setChosen(next)}>
              <SelectTrigger id={`${id}-currency`} className="w-full">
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
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          {styleLabels && (
            <SegmentedControl
              aria-label={t.style}
              value={style}
              onValueChange={setStyle}
              options={styles.map((value) => ({ value, label: styleLabels[value] }))}
            />
          )}
          <Label className="font-normal">
            <Checkbox
              checked={capitals[style]}
              onCheckedChange={(checked) => setCapitals({ ...capitals, [style]: checked === true })}
            />
            {t.upper}
          </Label>
        </div>
      </div>
      <Result id={id} words={words} reading={reading} money={money} locale={locale} />
    </div>
  );
}
