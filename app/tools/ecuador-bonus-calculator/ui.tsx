import { useId, useMemo, useState } from "react";
import { NumberField } from "~/components/number-field";
import { Breakdown, ResultCard, readAmount, usePayFormats, useToday } from "~/components/pay-result";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { type Bonus, bonuses, type Region, regions } from "~/lib/ecuador-labor";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import type { Span } from "../settlement-calculator/logic";
import { type Form, formFrom, initial, linkFields, linkValues } from "./link";
import { calculateBonus, type Mode, modes, paymentOptions } from "./logic";

export type Texts = {
  bonus: string;
  bonuses: Record<Bonus, string>;
  region: string;
  regions: Record<Region, string>;
  payment: string;
  mode: string;
  modes: Record<Mode, string>;
  pay: string;
  payHint: string;
  start: string;
  end: string;
  datesHint: string;
  missing: string;
  invalid: string;
  order: string;
  outside: string;
  result: string;
  amount: (bonus: Bonus, span: string) => string;
  part: (from: string, to: string, perMonth: string) => string;
  total: string;
  years: (count: number) => string;
  months: (count: number) => string;
  days: (count: number) => string;
  period: (from: string, to: string) => string;
  payBy: (date: string) => string;
  leaving: string;
  wage: (amount: string, date: string) => string;
  monthly: string;
  free: string;
};

function upcomingYearPayBy(today: string) {
  const options = paymentOptions(initial.bonus, initial.region, today);
  return options[options.length - 1].payBy;
}

function dateOrNull(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function Hint({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="text-sm text-pretty text-muted-foreground">
      {children}
    </p>
  );
}

export default function EcuadorBonusCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["ecuador-bonus-calculator"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const format = usePayFormats(lang, locale, "$");
  const today = useToday();
  const list = useMemo(() => new Intl.ListFormat(lang, { type: "conjunction" }), [lang]);
  const [form, setForm] = useState<Form>(initial);
  const set = (change: Partial<Form>) => setForm((current) => ({ ...current, ...change }));

  const options = paymentOptions(form.bonus, form.region, today);
  const upcoming = options[options.length - 1];
  const period = options.find((option) => option.payBy === form.payBy) ?? upcoming;
  const start = dateOrNull(form.start);
  const end = dateOrNull(form.end);
  const thirteenth = form.bonus === "thirteenth";
  const pay = readAmount(form.pay, locale);
  const reversed = start !== null && end !== null && end < start;
  const invalid = thirteenth && pay.invalid;
  const ready = !reversed && !invalid && (!thirteenth || pay.value !== null);
  const result = ready
    ? calculateBonus({ bonus: form.bonus, region: form.region, year: period.year, mode: form.mode, start, end, pay: pay.value ?? 0 })
    : null;
  const shown = result?.worked ? result : null;
  const problem = invalid ? t.invalid : reversed ? t.order : null;
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues(form, period.payBy),
    defaults: linkValues(initial, upcomingYearPayBy(today)),
    apply: (found) => setForm(formFrom(found)),
  });

  function spanText(span: Span) {
    const years = Math.floor(span.months / 12);
    const months = span.months % 12;
    const pieces = [years ? t.years(years) : "", months ? t.months(months) : "", span.days ? t.days(span.days) : ""].filter(Boolean);
    return pieces.length ? list.format(pieces) : t.days(0);
  }

  const rows = shown
    ? form.mode === "monthly"
      ? [
          ...shown.parts.map((part) => ({
            label: t.part(format.monthYear(part.from), format.monthYear(part.to), format.money(part.perMonth)),
            value: part.amount,
          })),
          ...(shown.parts.length > 1 ? [{ label: t.total, value: shown.total, strong: true }] : []),
        ]
      : [{ label: t.amount(form.bonus, spanText(shown.time)), value: shown.accumulated }]
    : [];
  const notes = shown
    ? [
        t.period(format.dayMonthYear(shown.period.from), format.dayMonthYear(shown.period.to)),
        ...(form.mode === "monthly" ? [t.monthly] : shown.leaves ? [t.leaving] : [t.payBy(format.dayMonthYear(shown.period.payBy))]),
        ...(shown.wage !== null && form.mode === "accumulated" ? [t.wage(format.plain(shown.wage), format.dayMonthYear(shown.paidOn))] : []),
        t.free,
      ]
    : [];

  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-12">
      <div className="grid content-start gap-6">
        <div className="grid gap-2">
          <span id={`${id}-bonus`} className="text-sm font-medium">
            {t.bonus}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-bonus`}
            value={form.bonus}
            onValueChange={(bonus) => set({ bonus, payBy: null })}
            options={bonuses.map((value) => ({ value, label: t.bonuses[value] }))}
          />
        </div>
        {!thirteenth && (
          <div className="grid gap-2">
            <span id={`${id}-region`} className="text-sm font-medium">
              {t.region}
            </span>
            <SegmentedControl
              aria-labelledby={`${id}-region`}
              value={form.region}
              onValueChange={(region) => set({ region, payBy: null })}
              options={regions.map((value) => ({ value, label: t.regions[value] }))}
            />
          </div>
        )}
        <div className="grid gap-2">
          <span id={`${id}-payment`} className="text-sm font-medium">
            {t.payment}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-payment`}
            value={period.payBy}
            onValueChange={(payBy) => set({ payBy })}
            options={options.map((option) => ({ value: option.payBy, label: format.month(option.payBy) }))}
          />
        </div>
        <div className="grid gap-2">
          <span id={`${id}-mode`} className="text-sm font-medium">
            {t.mode}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-mode`}
            value={form.mode}
            onValueChange={(mode) => set({ mode })}
            options={modes.map((value) => ({ value, label: t.modes[value] }))}
          />
        </div>
        {thirteenth && (
          <div className="grid gap-2">
            <Label htmlFor={`${id}-pay`}>{t.pay}</Label>
            <NumberField
              id={`${id}-pay`}
              value={form.pay}
              onChange={(value) => set({ pay: value })}
              aria-invalid={pay.invalid || undefined}
              aria-describedby={pay.invalid ? `${id}-problem ${id}-pay-hint` : `${id}-pay-hint`}
              className="w-full text-left"
            />
            <Hint id={`${id}-pay-hint`}>{t.payHint}</Hint>
          </div>
        )}
        <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-start`}>{t.start}</Label>
            <Input
              id={`${id}-start`}
              type="date"
              max={end ?? undefined}
              value={form.start}
              onChange={(event) => set({ start: event.target.value })}
              aria-invalid={reversed || undefined}
              aria-describedby={reversed ? `${id}-problem ${id}-dates-hint` : `${id}-dates-hint`}
              className="w-full tabular-nums"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-end`}>{t.end}</Label>
            <Input
              id={`${id}-end`}
              type="date"
              min={start ?? undefined}
              value={form.end}
              onChange={(event) => set({ end: event.target.value })}
              aria-invalid={reversed || undefined}
              aria-describedby={reversed ? `${id}-problem ${id}-dates-hint` : `${id}-dates-hint`}
              className="w-full tabular-nums"
            />
          </div>
          <div className="sm:col-span-2 md:col-span-1 lg:col-span-2">
            <Hint id={`${id}-dates-hint`}>{t.datesHint}</Hint>
          </div>
        </div>
      </div>
      <ResultCard
        label={t.result}
        value={shown?.total ?? null}
        shown={shown ? format.money(shown.total) : ""}
        inputs={`${id}-pay ${id}-start ${id}-end`}
        problem={problem}
        problemId={`${id}-problem`}
        link={link}
      >
        {!shown && !problem && <p className="border-t pt-5 text-pretty text-muted-foreground">{result ? t.outside : t.missing}</p>}
        {shown && (
          <>
            <Breakdown money={format.money} rows={rows} />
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
