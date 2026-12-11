import { useId, useMemo, useState } from "react";
import { NumberField } from "~/components/number-field";
import { Breakdown, ResultCard, readAmount, usePayFormats } from "~/components/pay-result";
import { CountrySelect } from "~/components/country-select";
import { Label } from "~/components/ui/label";
import { useMessages } from "~/i18n/context";
import { useLanguagesValue } from "~/lib/browser";
import { withVisitorRegion } from "~/lib/country";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Form, formFrom, linkFields, linkValues, samples } from "./link";
import {
  type Card,
  comparisonFactor,
  type Country,
  countries,
  countryFromLanguages,
  hasTerms,
  type Minimum,
  minimumFor,
  type Payoff,
  paces,
  payOff,
  payOffAt,
  usualTerms,
} from "./logic";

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
  share: string;
  floor: string;
  termsHint: (share: string, floor: string) => string;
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
  rules: {
    balance: string;
    limit: string;
    factor: (factor: string) => string;
    floor: string;
    percent: (share: string) => string;
    lowest: (amount: string) => string;
    all: string;
  };
  assumptions: string;
  vatNote: string;
};

const prefixes: Record<Country, string> = { MX: "$", PE: "S/ ", GB: "£", US: "$" };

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
  const detected = useLanguagesValue((languages) => countryFromLanguages(withVisitorRegion(languages), lang), countryFromLanguages([], lang));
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
      const linked = found.country ?? countryFromLanguages(withVisitorRegion(navigator.languages), lang);
      setChosen(found.country ?? null);
      setForms({ ...samples, [linked]: formFrom(found, linked) });
    },
  });
  const set = (change: Partial<Form>) => setForms((current) => ({ ...current, [country]: { ...current[country], ...change } }));

  const mexico = country === "MX";
  const peru = country === "PE";
  const terms = hasTerms(country) ? usualTerms[country] : null;
  const balance = readAmount(form.balance, locale);
  const rate = readAmount(form.rate, locale);
  const limit = readAmount(form.limit, locale);
  const factor = readAmount(form.factor, locale);
  const share = readAmount(form.share, locale);
  const floor = readAmount(form.floor, locale);
  const fixed = readAmount(form.fixed, locale);
  const own = mexico ? [limit] : peru ? [factor] : [share, floor];
  const ownIds = mexico ? [`${id}-limit`] : peru ? [`${id}-factor`] : [`${id}-share`, `${id}-floor`];
  const invalid = [balance, rate, fixed, ...own].some((reading) => reading.invalid);
  const factorLow = peru && factor.value !== null && factor.value < 1;
  const ready =
    !invalid &&
    !factorLow &&
    Boolean(balance.value) &&
    rate.value !== null &&
    (mexico ? Boolean(limit.value) : own.every((reading) => reading.value !== null));
  const card: Card | null = ready
    ? {
        country,
        balance: balance.value ?? 0,
        rate: (rate.value ?? 0) / 100,
        limit: limit.value ?? 0,
        factor: factor.value ?? comparisonFactor,
        share: (share.value ?? 0) / 100,
        floor: floor.value ?? 0,
      }
    : null;
  const first = card ? minimumFor(card, card.balance) : null;
  const low = first !== null && fixed.value !== null && fixed.value > 0 && fixed.value < first.amount;
  const plans = card
    ? [
        ...paces.map((pace) => ({ label: t.plans[pace], result: payOffAt(card, pace), varies: true })),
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
  function explain(minimum: Minimum) {
    if (minimum.rule === "factor") return t.rules.factor(format.number(factor.value ?? comparisonFactor));
    if (minimum.rule === "percent") return t.rules.percent(format.number(share.value ?? 0));
    if (minimum.rule === "lowest") return t.rules.lowest(format.money(minimum.amount));
    return t.rules[minimum.rule];
  }

  const notes = first ? [explain(first), t.assumptions, ...(mexico ? [t.vatNote] : [])] : [];
  const countryItems = useMemo(
    () => countries.map((value) => ({ value, label: regions.of(value) ?? value })).sort((a, b) => a.label.localeCompare(b.label, lang)),
    [regions, lang],
  );

  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-12">
      <div className="grid content-start gap-6">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-country`}>{t.country}</Label>
          <CountrySelect id={`${id}-country`} value={country} options={countryItems} onChange={setChosen} />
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
        ) : terms ? (
          <div className="grid gap-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor={`${id}-share`}>{t.share}</Label>
                <NumberField
                  id={`${id}-share`}
                  value={form.share}
                  onChange={(value) => set({ share: value })}
                  aria-invalid={share.invalid || undefined}
                  aria-describedby={share.invalid ? `${id}-problem ${id}-terms-hint` : `${id}-terms-hint`}
                  className="w-full text-left"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${id}-floor`}>{t.floor}</Label>
                <NumberField
                  id={`${id}-floor`}
                  value={form.floor}
                  onChange={(value) => set({ floor: value })}
                  aria-invalid={floor.invalid || undefined}
                  aria-describedby={floor.invalid ? `${id}-problem ${id}-terms-hint` : `${id}-terms-hint`}
                  className="w-full text-left"
                />
              </div>
            </div>
            <Hint id={`${id}-terms-hint`}>{t.termsHint(format.number(terms.share), format.plain(terms.floor))}</Hint>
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
        inputs={[`${id}-balance`, `${id}-rate`, ...ownIds, `${id}-fixed`].join(" ")}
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
