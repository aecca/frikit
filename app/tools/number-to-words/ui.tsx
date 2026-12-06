import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { NumberField } from "~/components/number-field";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useLanguagesValue } from "~/lib/browser";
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
  readAmount,
  type Style,
  stylesFor,
  upper,
} from "./logic";

type Texts = {
  amount: string;
  currency: string;
  none: string;
  names: Record<Currency, string>;
  style: string;
  styles: Record<Style, string> | null;
  upper: string;
  problems: Record<Problem, (example: string) => string>;
};

const texts: Record<Lang, Texts> = {
  es: {
    amount: "Monto",
    currency: "Moneda",
    none: "Sin moneda",
    names: {
      ARS: "Peso argentino",
      BOB: "Boliviano",
      BRL: "Real brasileño",
      CLP: "Peso chileno",
      COP: "Peso colombiano",
      CRC: "Colón costarricense",
      DOP: "Peso dominicano",
      EUR: "Euro",
      GBP: "Libra esterlina",
      GTQ: "Quetzal",
      HNL: "Lempira",
      MXN: "Peso mexicano",
      NIO: "Córdoba",
      PAB: "Balboa",
      PEN: "Sol peruano",
      PYG: "Guaraní",
      USD: "Dólar estadounidense",
      UYU: "Peso uruguayo",
      VES: "Bolívar",
    },
    style: "Formato",
    styles: { invoice: "Factura", text: "Texto" },
    upper: "Mayúsculas",
    problems: {
      number: (example) => `Escribe el monto en números, por ejemplo ${example}.`,
      negative: () => "Escribe el monto sin el signo menos.",
      range: (example) => `El monto puede llegar hasta ${example}.`,
    },
  },
  pt: {
    amount: "Valor",
    currency: "Moeda",
    none: "Sem moeda",
    names: {
      ARS: "Peso argentino",
      BOB: "Boliviano",
      BRL: "Real",
      CLP: "Peso chileno",
      COP: "Peso colombiano",
      CRC: "Colón costa-riquenho",
      DOP: "Peso dominicano",
      EUR: "Euro",
      GBP: "Libra esterlina",
      GTQ: "Quetzal",
      HNL: "Lempira",
      MXN: "Peso mexicano",
      NIO: "Córdoba",
      PAB: "Balboa",
      PEN: "Sol peruano",
      PYG: "Guarani",
      USD: "Dólar americano",
      UYU: "Peso uruguaio",
      VES: "Bolívar",
    },
    style: "Formato",
    styles: null,
    upper: "Maiúsculas",
    problems: {
      number: (example) => `Digite o valor em números, por exemplo ${example}.`,
      negative: () => "Digite o valor sem o sinal de menos.",
      range: (example) => `O valor pode ir até ${example}.`,
    },
  },
  en: {
    amount: "Amount",
    currency: "Currency",
    none: "No currency",
    names: {
      ARS: "Argentine peso",
      BOB: "Boliviano",
      BRL: "Brazilian real",
      CLP: "Chilean peso",
      COP: "Colombian peso",
      CRC: "Costa Rican colón",
      DOP: "Dominican peso",
      EUR: "Euro",
      GBP: "Pound sterling",
      GTQ: "Quetzal",
      HNL: "Lempira",
      MXN: "Mexican peso",
      NIO: "Córdoba",
      PAB: "Balboa",
      PEN: "Peruvian sol",
      PYG: "Guaraní",
      USD: "US dollar",
      UYU: "Uruguayan peso",
      VES: "Bolívar",
    },
    style: "Format",
    styles: { invoice: "Check", text: "Text" },
    upper: "Uppercase",
    problems: {
      number: (example) => `Type the amount in numbers, like ${example}.`,
      negative: () => "Type the amount without the minus sign.",
      range: (example) => `The amount can go up to ${example}.`,
    },
  },
};

export default function NumberToWords({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const detected = useLanguagesValue((languages) => currencyFromLanguages(languages, lang), currencyFromLanguages([], lang));
  const styles = stylesFor(lang);
  const styleLabels = t.styles;
  const [text, setText] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Money | null>(null);
  const [style, setStyle] = useState<Style>(styles[0]);
  const [capitals, setCapitals] = useState<Record<Style, boolean>>({ invoice: true, text: false });

  const money = chosen ?? detected;
  const decimals = (value: number) => value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const shown = text ?? decimals(1250.5);
  const reading = readAmount(shown, locale, money);
  const plain = reading.kind === "amount" ? amountInWords(reading.amount, money, lang, style) : null;
  const words = plain !== null && capitals[style] ? upper(plain, lang) : plain;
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
              ? t.problems[problem](decimals(problem === "range" ? 999_999_999_999.99 : 1250.5))
              : reading.kind === "amount"
                ? formatAmount(reading.amount, money, locale)
                : null}
          </p>
          <CopyButton lang={lang} value={words ?? ""} />
        </div>
      </div>
    </div>
  );
}
