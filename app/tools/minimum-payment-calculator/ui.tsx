import { useId, useMemo, useState } from "react";
import { NumberField } from "~/components/number-field";
import { Breakdown, ResultCard, readAmount, usePayFormats } from "~/components/pay-result";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { visitorCountry } from "~/lib/country";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Form, formFrom, linkFields, linkValues, samples } from "./link";
import { type Card, type Country, countries, minimumFor, type Payoff, payOff } from "./logic";

export type Texts = {
  country: string;
  balance: string;
  balanceHint: Record<Country, string>;
  rate: Record<Country, string>;
  rateHint: Record<Country, string>;
  limit: string;
  factor: string;
  factorHint: string;
  factorLow: string;
  fixed: string;
  fixedHint: string;
  missing: Record<Country, string>;
  invalid: string;
  low: (amount: string) => string;
  result: string;
  interest: string;
  vat: string;
  capital: string;
  minimum: string;
  plan: string;
  time: string;
  cost: Record<Country, string>;
  plans: { minimum: string; double: string; five: string };
  fixedPlan: (amount: string) => string;
  first: (amount: string) => string;
  years: (count: number) => string;
  months: (count: number) => string;
  never: string;
  rules: { balance: string; limit: string; factor: (factor: string) => string; floor: string; all: string };
  assumptions: string;
  vatNote: string;
};

const prefixes: Record<Country, string> = { MX: "$", PE: "S/ " };

function detectedCountry(): Country {
  const country = visitorCountry();
  return countries.find((item) => item === country) ?? "MX";
}

function Hint({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="text-sm text-pretty text-muted-foreground">
      {children}
    </p>
  );
}

export default function MinimumPaymentCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["minimum-payment-calculator"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const detected = useBrowserValue(detectedCountry, "MX");
  const [chosen, setChosen] = useState<Country | null>(null);
  const country = chosen ?? detected;
  const format = usePayFormats(lang, locale, prefixes[country]);
  const list = useMemo(() => new Intl.ListFormat(lang, { type: "conjunction" }), [lang]);
  const regions = useMemo(() => new Intl.DisplayNames([lang], { type: "region" }), [lang]);
  const [forms, setForms] = useState(samples);
  const form = forms[country];
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues(country, form),
    defaults: linkValues(detected, samples[detected]),
    apply: (found) => {
      const linked = found.country ?? detectedCountry();
      setChosen(found.country ?? null);
      setForms({ ...samples, [linked]: formFrom(found, linked) });
    },
  });
  const set = (change: Partial<Form>) => setForms((current) => ({ ...current, [country]: { ...current[country], ...change } }));

  const mexico = country === "MX";
  const balance = readAmount(form.balance, locale);
  const rate = readAmount(form.rate, locale);
  const limit = readAmount(form.limit, locale);
  const factor = readAmount(form.factor, locale);
  const fixed = readAmount(form.fixed, locale);
  const invalid = [balance, rate, fixed, mexico ? limit : factor].some((reading) => reading.invalid);
  const factorLow = !mexico && factor.value !== null && factor.value < 1;
  const ready =
    !invalid && !factorLow && Boolean(balance.value) && rate.value !== null && (mexico ? Boolean(limit.value) : factor.value !== null);
  const card: Card | null = ready
    ? { country, balance: balance.value ?? 0, rate: (rate.value ?? 0) / 100, limit: limit.value ?? 0, factor: factor.value ?? 24 }
    : null;
  const first = card ? minimumFor(card, card.balance) : null;
  const low = first !== null && fixed.value !== null && fixed.value > 0 && fixed.value < first.amount;
  const plans = card
    ? [
        { label: t.plans.minimum, result: payOff(card, { times: 1 }), varies: true },
        { label: t.plans.double, result: payOff(card, { times: 2 }), varies: true },
        { label: t.plans.five, result: payOff(card, { times: 5 }), varies: true },
        ...(fixed.value && !low ? [{ label: t.fixedPlan(format.money(fixed.value)), result: payOff(card, { fixed: fixed.value }), varies: false }] : []),
      ]
    : [];
  const problem = invalid ? t.invalid : factorLow ? t.factorLow : low && first ? t.low(format.money(first.amount)) : null;

  function duration(result: Payoff) {
    if (!result.ended) return t.never;
    const years = Math.floor(result.months / 12);
    const months = result.months % 12;
    return list.format([years ? t.years(years) : "", months ? t.months(months) : ""].filter(Boolean));
  }

  const rows = first
    ? [
        { label: t.interest, value: first.interest },
        ...(mexico ? [{ label: t.vat, value: first.vat }] : []),
        { label: t.capital, value: first.capital },
        { label: t.minimum, value: first.amount, strong: true },
      ]
    : [];
  const rule = first
    ? first.rule === "factor"
      ? t.rules.factor(format.number(factor.value ?? 24))
      : t.rules[first.rule]
    : "";
  const notes = first ? [rule, t.assumptions, ...(mexico ? [t.vatNote] : [])] : [];
  const countryItems = countries.map((value) => ({ value, label: regions.of(value) ?? value }));

  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-12">
      <div className="grid content-start gap-6">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-country`}>{t.country}</Label>
          <Select items={countryItems} value={country} onValueChange={(value) => value && setChosen(value)}>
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
          <Label htmlFor={`${id}-balance`}>{t.balance}</Label>
          <NumberField
            id={`${id}-balance`}
            value={form.balance}
            onChange={(value) => set({ balance: value })}
            aria-invalid={balance.invalid || undefined}
            aria-describedby={balance.invalid ? `${id}-problem ${id}-balance-hint` : `${id}-balance-hint`}
            className="w-full text-left"
          />
          <Hint id={`${id}-balance-hint`}>{t.balanceHint[country]}</Hint>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-rate`}>{t.rate[country]}</Label>
          <NumberField
            id={`${id}-rate`}
            value={form.rate}
            onChange={(value) => set({ rate: value })}
            aria-invalid={rate.invalid || undefined}
            aria-describedby={rate.invalid ? `${id}-problem ${id}-rate-hint` : `${id}-rate-hint`}
            className="w-full text-left"
          />
          <Hint id={`${id}-rate-hint`}>{t.rateHint[country]}</Hint>
        </div>
        {mexico ? (
          <div className="grid gap-2">
            <Label htmlFor={`${id}-limit`}>{t.limit}</Label>
            <NumberField
              id={`${id}-limit`}
              value={form.limit}
              onChange={(value) => set({ limit: value })}
              aria-invalid={limit.invalid || undefined}
              aria-describedby={limit.invalid ? `${id}-problem` : undefined}
              className="w-full text-left"
            />
          </div>
        ) : (
          <div className="grid gap-2">
            <Label htmlFor={`${id}-factor`}>{t.factor}</Label>
            <NumberField
              id={`${id}-factor`}
              value={form.factor}
              onChange={(value) => set({ factor: value })}
              aria-invalid={factor.invalid || factorLow || undefined}
              aria-describedby={factor.invalid || factorLow ? `${id}-problem ${id}-factor-hint` : `${id}-factor-hint`}
              className="w-full text-left"
            />
            <Hint id={`${id}-factor-hint`}>{t.factorHint}</Hint>
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor={`${id}-fixed`}>{t.fixed}</Label>
          <NumberField
            id={`${id}-fixed`}
            value={form.fixed}
            onChange={(value) => set({ fixed: value })}
            aria-invalid={fixed.invalid || low || undefined}
            aria-describedby={fixed.invalid || low ? `${id}-problem ${id}-fixed-hint` : `${id}-fixed-hint`}
            className="w-full text-left"
          />
          <Hint id={`${id}-fixed-hint`}>{t.fixedHint}</Hint>
        </div>
      </div>
      <ResultCard
        label={t.result}
        value={first?.amount ?? null}
        shown={first ? format.money(first.amount) : ""}
        inputs={`${id}-balance ${id}-rate ${mexico ? `${id}-limit` : `${id}-factor`} ${id}-fixed`}
        problem={problem}
        problemId={`${id}-problem`}
        link={link}
      >
        {!first && !problem && <p className="border-t pt-5 text-pretty text-muted-foreground">{t.missing[country]}</p>}
        {first && (
          <>
            <Breakdown money={format.money} rows={rows} />
            <table className="w-full border-t text-sm tabular-nums">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="pt-5 pb-2 text-left font-medium">
                    {t.plan}
                  </th>
                  <th scope="col" className="px-3 pt-5 pb-2 text-right font-medium">
                    {t.time}
                  </th>
                  <th scope="col" className="pt-5 pb-2 text-right font-medium">
                    {t.cost[country]}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {plans.map((plan) => (
                  <tr key={plan.label}>
                    <th scope="row" className="py-2.5 pr-3 text-left align-top font-normal">
                      <span className="block">{plan.label}</span>
                      {plan.varies && <span className="block text-muted-foreground">{t.first(format.money(plan.result.first))}</span>}
                    </th>
                    <td className="px-3 py-2.5 text-right align-top text-balance">{duration(plan.result)}</td>
                    <td className="py-2.5 text-right align-top font-medium whitespace-nowrap">{format.money(plan.result.interest)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="grid gap-2 text-sm text-pretty text-muted-foreground">
              {notes.map((note) => (
                <p key={note}>{note}</p>
              ))}
            </div>
          </>
        )}
      </ResultCard>
    </div>
  );
}
