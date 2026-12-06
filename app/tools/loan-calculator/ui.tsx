import { DownloadIcon } from "lucide-react";
import { useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useLanguagesValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import {
  calculateLoan,
  csvHeaders,
  csvNames,
  type Field,
  maxMonths,
  maxRate,
  problemOf,
  type RateKind,
  rateKindFromLanguages,
  rateKinds,
  scheduleCsv,
} from "./logic";

type Texts = {
  amount: string;
  rate: string;
  kind: string;
  kinds: Record<RateKind, string>;
  months: string;
  monthsUnit: string;
  fees: string;
  optional: string;
  payment: string;
  includesFees: (fees: string) => string;
  interest: string;
  feesTotal: string;
  total: string;
  rates: (monthly: string, effective: string) => string;
  last: (amount: string) => string;
  schedule: string;
  download: string;
  problems: Record<Field, (max: string) => string>;
};

const texts: Record<Lang, Texts> = {
  es: {
    amount: "Monto del préstamo",
    rate: "Tasa de interés",
    kind: "Tipo de tasa",
    kinds: { effective: "TEA (efectiva anual)", nominal: "TNA (nominal anual)", monthly: "TEM (mensual)" },
    months: "Plazo",
    monthsUnit: "meses",
    fees: "Seguros y comisiones al mes",
    optional: "Opcional",
    payment: "Cuota mensual",
    includesFees: (fees) => `Incluye ${fees} de seguros y comisiones.`,
    interest: "Intereses",
    feesTotal: "Seguros y comisiones",
    total: "Total a pagar",
    rates: (monthly, effective) => `Tasa mensual ${monthly} %, TEA ${effective} %.`,
    last: (amount) => `La última cuota es de ${amount}.`,
    schedule: "Tabla de pagos",
    download: "Descargar CSV",
    problems: {
      amount: () => "Escribe un monto mayor que 0.",
      rate: (max) => `Escribe una tasa de 0 a ${max} %.`,
      months: (max) => `Escribe un plazo de 1 a ${max} meses, sin decimales.`,
      fees: () => "Escribe un monto de 0 o más, o déjalo vacío.",
    },
  },
  pt: {
    amount: "Valor do empréstimo",
    rate: "Taxa de juros",
    kind: "Tipo de taxa",
    kinds: { effective: "Efetiva ao ano", nominal: "Nominal ao ano", monthly: "Ao mês" },
    months: "Prazo",
    monthsUnit: "meses",
    fees: "Seguros e tarifas por mês",
    optional: "Opcional",
    payment: "Parcela mensal",
    includesFees: (fees) => `Inclui ${fees} de seguros e tarifas.`,
    interest: "Juros",
    feesTotal: "Seguros e tarifas",
    total: "Total a pagar",
    rates: (monthly, effective) => `Taxa mensal ${monthly} %, taxa anual efetiva ${effective} %.`,
    last: (amount) => `A última parcela é de ${amount}.`,
    schedule: "Tabela de pagamentos",
    download: "Baixar CSV",
    problems: {
      amount: () => "Digite um valor maior que 0.",
      rate: (max) => `Digite uma taxa de 0 a ${max} %.`,
      months: (max) => `Digite um prazo de 1 a ${max} meses, sem casas decimais.`,
      fees: () => "Digite um valor de 0 ou mais, ou deixe em branco.",
    },
  },
  en: {
    amount: "Loan amount",
    rate: "Interest rate",
    kind: "Rate type",
    kinds: { effective: "Effective annual (EAR)", nominal: "Nominal annual (APR)", monthly: "Monthly" },
    months: "Term",
    monthsUnit: "months",
    fees: "Monthly insurance and fees",
    optional: "Optional",
    payment: "Monthly payment",
    includesFees: (fees) => `Includes ${fees} of insurance and fees.`,
    interest: "Interest",
    feesTotal: "Insurance and fees",
    total: "Total paid",
    rates: (monthly, effective) => `Monthly rate ${monthly} %, effective annual rate ${effective} %.`,
    last: (amount) => `The last payment is ${amount}.`,
    schedule: "Payment schedule",
    download: "Download CSV",
    problems: {
      amount: () => "Type an amount greater than 0.",
      rate: (max) => `Type a rate from 0 to ${max} %.`,
      months: (max) => `Type a term from 1 to ${max} whole months.`,
      fees: () => "Type an amount of 0 or more, or leave it empty.",
    },
  },
};

const defaultRates: Record<RateKind, number> = { effective: 15, nominal: 15, monthly: 1.5 };

function decimalOf(locale: string) {
  return new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === "decimal")?.value ?? ".";
}

export default function LoanCalculator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const headers = csvHeaders[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const detected = useLanguagesValue((languages) => rateKindFromLanguages(languages, lang), rateKindFromLanguages([], lang));
  const [chosenKind, setChosenKind] = useState<RateKind | null>(null);
  const [amountText, setAmountText] = useState<string | null>(null);
  const [rateText, setRateText] = useState<string | null>(null);
  const [monthsText, setMonthsText] = useState("24");
  const [feesText, setFeesText] = useState("");

  const kind = chosenKind ?? detected;
  const show = (value: number, digits = 2) => formatNumber(value, locale, digits);
  const money = (cents: number) =>
    (cents / 100).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const amountShown = amountText ?? show(10_000);
  const rateShown = rateText ?? show(defaultRates[kind]);
  const read = (text: string) => parseNumber(text.replace(/%\s*$/, ""), locale) ?? Number.NaN;
  const input = {
    amount: read(amountShown),
    rate: read(rateShown),
    kind,
    months: read(monthsText),
    fees: feesText.trim() ? read(feesText) : 0,
  };
  const problem = problemOf(input);
  const loan = problem ? null : calculateLoan(input);
  const problemText = problem
    ? t.problems[problem](problem === "months" ? show(maxMonths) : show(maxRate[kind]))
    : null;
  const invalid = (field: Field) => (problem === field ? { "aria-invalid": true, "aria-describedby": `${id}-problem` } : {});
  const withFees = loan !== null && loan.fees > 0;

  const kindItems = rateKinds.map((value) => ({ value, label: t.kinds[value] }));

  function download() {
    if (!loan) return;
    saveBlob(new Blob([scheduleCsv(loan, lang, decimalOf(locale))], { type: "text/csv;charset=utf-8" }), csvNames[lang]);
  }

  return (
    <div className="grid gap-14">
      <div className="grid gap-10 md:grid-cols-2 md:gap-12">
        <div className="grid content-start gap-6">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-amount`}>{t.amount}</Label>
            <NumberField
              id={`${id}-amount`}
              value={amountShown}
              onChange={setAmountText}
              className="w-full text-left"
              {...invalid("amount")}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-rate`}>{t.rate}</Label>
            <div className="flex items-center gap-2">
              <NumberField id={`${id}-rate`} value={rateShown} onChange={setRateText} className="w-24" {...invalid("rate")} />
              <span className="text-muted-foreground">%</span>
              <Select items={kindItems} value={kind} onValueChange={(next) => next && setChosenKind(next)}>
                <SelectTrigger aria-label={t.kind} className="ml-1 min-w-0 flex-1 [contain:inline-size]">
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
          <div className="grid gap-2">
            <Label htmlFor={`${id}-months`}>{t.months}</Label>
            <div className="flex items-center gap-2">
              <NumberField
                id={`${id}-months`}
                inputMode="numeric"
                value={monthsText}
                onChange={setMonthsText}
                className="w-24"
                {...invalid("months")}
              />
              <span className="text-muted-foreground">{t.monthsUnit}</span>
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-fees`}>
              {t.fees}
              <span className="font-normal text-muted-foreground">{t.optional}</span>
            </Label>
            <NumberField
              id={`${id}-fees`}
              value={feesText}
              onChange={setFeesText}
              placeholder={show(0)}
              className="w-40"
              {...invalid("fees")}
            />
          </div>
        </div>
        <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
          <div className="grid gap-1">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
              <div className="grid min-w-0 gap-1">
                <span className="text-sm text-muted-foreground">{t.payment}</span>
                <output
                  htmlFor={`${id}-amount ${id}-rate ${id}-months ${id}-fees`}
                  aria-live="polite"
                  className="text-4xl font-semibold tracking-tight break-all tabular-nums"
                >
                  {loan ? money(loan.payment) : <span className="text-muted-foreground/60">—</span>}
                </output>
              </div>
              <CopyButton lang={lang} value={loan ? money(loan.payment) : ""} />
            </div>
            {problemText && (
              <p id={`${id}-problem`} className="mt-1 text-pretty text-destructive">
                {problemText}
              </p>
            )}
            {withFees && <p className="text-pretty text-muted-foreground">{t.includesFees(money(loan.rows[0].fees))}</p>}
          </div>
          {loan && (
            <>
              <dl className="grid gap-2.5 border-t pt-5">
                {[
                  { label: t.interest, value: loan.interest },
                  ...(withFees ? [{ label: t.feesTotal, value: loan.fees }] : []),
                  { label: t.total, value: loan.total },
                ].map((row) => (
                  <div key={row.label} className="flex items-baseline justify-between gap-4">
                    <dt className="text-muted-foreground">{row.label}</dt>
                    <dd className="font-medium tabular-nums">{money(row.value)}</dd>
                  </div>
                ))}
              </dl>
              <div className="grid gap-1 text-sm text-pretty text-muted-foreground">
                <p>{t.rates(show(loan.monthlyRate * 100, 4), show(loan.effectiveRate * 100))}</p>
                {loan.lastPayment !== loan.payment && <p>{t.last(money(loan.lastPayment))}</p>}
              </div>
            </>
          )}
        </div>
      </div>
      {loan && (
        <section aria-labelledby={`${id}-schedule`} className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id={`${id}-schedule`} className="text-lg font-semibold tracking-tight">
              {t.schedule}
            </h2>
            <Button variant="outline" onClick={download}>
              <DownloadIcon />
              {t.download}
            </Button>
          </div>
          <div className="max-h-[30rem] overflow-auto rounded-xl border">
            <table className="w-full text-sm tabular-nums">
              <thead className="sticky top-0 bg-card text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">
                <tr>
                  <th scope="col" className="px-3 py-2.5 sm:px-4 text-left font-medium">
                    {headers.month}
                  </th>
                  {[headers.payment, headers.interest, headers.principal, ...(withFees ? [headers.fees] : []), headers.balance].map(
                    (name) => (
                      <th key={name} scope="col" className="px-3 py-2.5 sm:px-4 text-right font-medium whitespace-nowrap">
                        {name}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="divide-y">
                {loan.rows.map((row) => (
                  <tr key={row.month}>
                    <td className="px-3 py-2 sm:px-4 text-muted-foreground">{row.month}</td>
                    <td className="px-3 py-2 sm:px-4 text-right">{money(row.payment)}</td>
                    <td className="px-3 py-2 sm:px-4 text-right">{money(row.interest)}</td>
                    <td className="px-3 py-2 sm:px-4 text-right">{money(row.principal)}</td>
                    {withFees && <td className="px-3 py-2 sm:px-4 text-right">{money(row.fees)}</td>}
                    <td className="px-3 py-2 sm:px-4 text-right">{money(row.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
