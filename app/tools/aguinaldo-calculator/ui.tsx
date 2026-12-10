import { useId, useMemo, useState } from "react";
import { NumberField } from "~/components/number-field";
import { Breakdown, ResultCard, readAmount, usePayFormats, useToday } from "~/components/pay-result";
import { Input } from "~/components/ui/input";
import { CountrySelect } from "~/components/country-select";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { visitorCountry } from "~/lib/country";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Forms, formsFrom, linkFields, linkValues, samples } from "./link";
import {
  type ArgentinaInput,
  argentinaAguinaldo,
  type Country,
  countries,
  dailyDivisor,
  legalDays,
  type MexicoInput,
  mexicoAguinaldo,
  type Period,
  type PayKind,
  payKinds,
  paymentOptions,
  perWeekOptions,
  type UruguayInput,
  upcomingPeriod,
  uruguayAguinaldo,
  weeksPerMonth,
} from "./logic";

export type Texts = {
  country: string;
  payment: string;
  best: string;
  bestHint: string;
  monthly: string;
  monthlyHint: (divisor: number) => string;
  days: string;
  daysHint: (days: number) => string;
  start: string;
  end: string;
  datesHint: string;
  startHint: (year: number) => string;
  missing: { AR: string; MX: string; UY: Record<PayKind, string> };
  invalid: string;
  fewDays: (days: number) => string;
  order: string;
  outside: string;
  result: string;
  daily: string;
  exempt: (days: number) => string;
  exemptAll: string;
  taxable: string;
  total: string;
  semester: (days: number, of: number) => string;
  year: (days: number, of: number, year: number) => string;
  payBy: (date: string) => string;
  settlement: { AR: string; UY: string };
  gross: Record<Country, string>;
  uma: (year: number, used: number) => string;
  minimumWage: (days: number) => string;
  borderWage: (days: number) => string;
  UY: {
    kind: string;
    kinds: Record<PayKind, string>;
    salary: string;
    salaryHint: string;
    wage: string;
    wageHint: string;
    perWeek: string;
    worked: string;
    workedHint: (weeks: string) => string;
    months: (count: number) => string;
    days: (count: number) => string;
    wages: (count: string) => string;
    earned: (span: string) => string;
    amount: (divisor: number) => string;
    estimated: (perWeek: string, weeks: string) => string;
    decree: (year: number, used: number) => string;
  };
};

type Row = { label: string; value: number; strong?: boolean };

type Outcome = { amount: number; rows: Row[]; notes: string[] };

type Context = {
  t: Texts;
  format: ReturnType<typeof usePayFormats>;
  period: Period;
  left: boolean;
  span: (worked: { months: number; days: number }) => string;
};

function detectedCountry(): Country {
  const country = visitorCountry();
  return countries.find((item) => item === country) ?? "MX";
}

function dateOrNull(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function payNote({ t, format, period, left }: Context, settlement: string) {
  return left ? settlement : t.payBy(format.dayMonth(period.payBy));
}

function argentinaOutcome(context: Context, input: ArgentinaInput): Outcome | null {
  const { t } = context;
  const result = argentinaAguinaldo(input);
  if (result.days === 0) return null;
  return {
    amount: result.amount,
    rows: [
      { label: t.best, value: result.bestSalary },
      { label: t.total, value: result.amount, strong: true },
    ],
    notes: [t.semester(result.days, result.periodDays), payNote(context, t.settlement.AR), t.gross.AR],
  };
}

function mexicoOutcome({ t, format, period }: Context, input: MexicoInput): Outcome | null {
  const result = mexicoAguinaldo(input);
  if (result.worked === 0) return null;
  const umaYear = Number(result.umaFrom.slice(0, 4));
  return {
    amount: result.amount,
    rows: [
      { label: t.daily, value: result.daily },
      { label: result.exempt > result.exemptLimit ? t.exemptAll : t.exempt(result.umaDays), value: result.exempt },
      { label: t.taxable, value: result.taxable },
      { label: t.total, value: result.amount, strong: true },
    ],
    notes: [
      ...(result.worked < result.yearDays ? [t.year(result.worked, result.yearDays, period.year)] : []),
      t.payBy(format.dayMonth(period.payBy)),
      ...(umaYear < period.year ? [t.uma(period.year, umaYear)] : []),
      ...(result.minimumWage === "general" ? [t.minimumWage(legalDays)] : result.minimumWage === "border" ? [t.borderWage(legalDays)] : []),
      t.gross.MX,
    ],
  };
}

function uruguayOutcome(context: Context, input: UruguayInput): Outcome | null {
  const { t, format, period, left, span } = context;
  const result = uruguayAguinaldo(input);
  if (result.to < result.from) return null;
  const basis = result.jornales === null ? span(result.worked) : t.UY.wages(format.number(result.jornales));
  const perWeek = input.pay.kind === "daily" ? input.pay.daysPerWeek : 0;
  return {
    amount: result.amount,
    rows: [
      { label: t.UY.earned(basis), value: result.earned },
      { label: t.UY.amount(result.divisor), value: result.amount, strong: true },
    ],
    notes: [
      ...(result.estimated ? [t.UY.estimated(format.number(perWeek), format.number(weeksPerMonth))] : []),
      payNote(context, t.settlement.UY),
      ...(!left && result.payByYear < period.year ? [t.UY.decree(period.year, result.payByYear)] : []),
      t.gross.UY,
    ],
  };
}

function Hint({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="text-sm text-pretty text-muted-foreground">
      {children}
    </p>
  );
}

export default function AguinaldoCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["aguinaldo-calculator"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const format = usePayFormats(lang, locale, "$");
  const today = useToday();
  const regions = useMemo(() => new Intl.DisplayNames([lang], { type: "region" }), [lang]);
  const list = useMemo(() => new Intl.ListFormat(lang, { type: "conjunction" }), [lang]);
  const detected = useBrowserValue(detectedCountry, "MX");
  const [chosen, setChosen] = useState<Country | null>(null);
  const country = chosen ?? detected;
  const [forms, setForms] = useState(samples);
  const form = forms[country];
  const uruguay = forms.UY;

  function change<Key extends Country>(key: Key) {
    return (update: Partial<Forms[Key]>) => setForms((current) => ({ ...current, [key]: { ...current[key], ...update } }));
  }

  const set = change(country);
  const setUruguay = change("UY");

  const options = paymentOptions(country, today);
  const upcoming = options[options.length - 1];
  const period = options.find((option) => option.payBy === form.payBy) ?? upcoming;
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues(country, forms, period.payBy),
    defaults: linkValues(detected, samples, upcomingPeriod(detected, today).payBy),
    apply: (found) => {
      setChosen(found.country ?? null);
      setForms(formsFrom(found, found.country ?? detectedCountry()));
    },
  });

  const mexico = country === "MX";
  const daily = country === "UY" && uruguay.kind === "daily";
  const salary = readAmount(daily ? uruguay.wage : form.salary, locale);
  const days = readAmount(forms.MX.days, locale);
  const worked = readAmount(uruguay.worked, locale);
  const start = dateOrNull(form.start);
  const end = country === "MX" ? null : dateOrNull(forms[country].end);
  const reversed = start !== null && end !== null && end < start;
  const invalid = salary.invalid || (mexico && days.invalid) || (daily && worked.invalid);
  const few = mexico && days.value !== null && days.value < legalDays;
  const problem = invalid ? t.invalid : few ? t.fewDays(legalDays) : reversed ? t.order : null;
  const ready = problem === null && salary.value !== null;
  const pay = salary.value ?? 0;

  function span(value: { months: number; days: number }) {
    const pieces = [value.months ? t.UY.months(value.months) : "", value.days ? t.UY.days(value.days) : ""].filter(Boolean);
    return pieces.length ? list.format(pieces) : t.UY.days(0);
  }

  const context: Context = { t, format, period, left: end !== null && end < period.payBy, span };
  const outcome = !ready
    ? null
    : country === "AR"
      ? argentinaOutcome(context, { period, bestSalary: pay, start, end })
      : country === "MX"
        ? mexicoOutcome(context, { period, monthly: pay, days: days.value ?? legalDays, start })
        : uruguayOutcome(context, {
            period,
            pay: daily ? { kind: "daily", wage: pay, variable: 0, daysPerWeek: uruguay.perWeek } : { kind: "monthly", salary: pay, variable: 0 },
            start,
            end,
            days: daily ? worked.value : null,
          });
  const missing = country === "UY" ? t.missing.UY[uruguay.kind] : t.missing[country];
  const countryItems = countries.map((value) => ({ value, label: regions.of(value) ?? value }));
  const fields = mexico ? ["salary", "days", "start"] : country === "AR" ? ["salary", "start", "end"] : ["kind", "salary", ...(daily ? ["per-week", "worked"] : []), "start", "end"];
  const inputs = ["period", ...fields].map((field) => `${id}-${field}`).join(" ");
  const salaryLabel = mexico ? t.monthly : country === "AR" ? t.best : daily ? t.UY.wage : t.UY.salary;
  const salaryHint = mexico ? t.monthlyHint(dailyDivisor) : country === "AR" ? t.bestHint : daily ? t.UY.wageHint : t.UY.salaryHint;

  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-12">
      <div className="grid content-start gap-6">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-country`}>{t.country}</Label>
          <CountrySelect id={`${id}-country`} value={country} options={countryItems} onChange={setChosen} />
        </div>
        <div className="grid gap-2">
          <span id={`${id}-period-label`} className="text-sm font-medium">
            {t.payment}
          </span>
          <SegmentedControl
            id={`${id}-period`}
            aria-labelledby={`${id}-period-label`}
            value={period.payBy}
            onValueChange={(payBy) => set({ payBy })}
            options={options.map((option) => ({ value: option.payBy, label: format.month(option.payBy) }))}
          />
        </div>
        {country === "UY" && (
          <div className="grid gap-2">
            <span id={`${id}-kind-label`} className="text-sm font-medium">
              {t.UY.kind}
            </span>
            <SegmentedControl
              id={`${id}-kind`}
              aria-labelledby={`${id}-kind-label`}
              value={uruguay.kind}
              onValueChange={(kind) => setUruguay({ kind })}
              options={payKinds.map((kind) => ({ value: kind, label: t.UY.kinds[kind] }))}
            />
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor={`${id}-salary`}>{salaryLabel}</Label>
          <NumberField
            id={`${id}-salary`}
            value={daily ? uruguay.wage : form.salary}
            onChange={(value) => (daily ? setUruguay({ wage: value }) : set({ salary: value }))}
            aria-invalid={salary.invalid || undefined}
            aria-describedby={salary.invalid ? `${id}-problem ${id}-salary-hint` : `${id}-salary-hint`}
            className="w-full text-left"
          />
          <Hint id={`${id}-salary-hint`}>{salaryHint}</Hint>
        </div>
        {daily && (
          <>
            <div className="grid gap-2">
              <span id={`${id}-per-week-label`} className="text-sm font-medium">
                {t.UY.perWeek}
              </span>
              <SegmentedControl
                id={`${id}-per-week`}
                aria-labelledby={`${id}-per-week-label`}
                value={String(uruguay.perWeek)}
                onValueChange={(value) => setUruguay({ perWeek: perWeekOptions.find((option) => String(option) === value) ?? uruguay.perWeek })}
                options={perWeekOptions.map((option) => ({ value: String(option), label: format.number(option) }))}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`${id}-worked`}>{t.UY.worked}</Label>
              <NumberField
                id={`${id}-worked`}
                value={uruguay.worked}
                onChange={(value) => setUruguay({ worked: value })}
                aria-invalid={worked.invalid || undefined}
                aria-describedby={worked.invalid ? `${id}-problem ${id}-worked-hint` : `${id}-worked-hint`}
                className="w-full text-left"
              />
              <Hint id={`${id}-worked-hint`}>{t.UY.workedHint(format.number(weeksPerMonth))}</Hint>
            </div>
          </>
        )}
        {mexico && (
          <div className="grid gap-2">
            <Label htmlFor={`${id}-days`}>{t.days}</Label>
            <NumberField
              id={`${id}-days`}
              value={forms.MX.days}
              onChange={(value) => change("MX")({ days: value })}
              aria-invalid={days.invalid || few || undefined}
              aria-describedby={days.invalid || few ? `${id}-problem ${id}-days-hint` : `${id}-days-hint`}
              className="w-full text-left"
            />
            <Hint id={`${id}-days-hint`}>{t.daysHint(legalDays)}</Hint>
          </div>
        )}
        {mexico ? (
          <div className="grid gap-2">
            <Label htmlFor={`${id}-start`}>{t.start}</Label>
            <Input
              id={`${id}-start`}
              type="date"
              max={period.to}
              value={form.start}
              onChange={(event) => set({ start: event.target.value })}
              aria-describedby={`${id}-start-hint`}
              className="w-full tabular-nums"
            />
            <Hint id={`${id}-start-hint`}>{t.startHint(period.year)}</Hint>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor={`${id}-start`}>{t.start}</Label>
              <Input
                id={`${id}-start`}
                type="date"
                max={end ?? period.to}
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
                min={start ?? period.from}
                value={forms[country].end}
                onChange={(event) => change(country)({ end: event.target.value })}
                aria-invalid={reversed || undefined}
                aria-describedby={reversed ? `${id}-problem ${id}-dates-hint` : `${id}-dates-hint`}
                className="w-full tabular-nums"
              />
            </div>
            <div className="sm:col-span-2 md:col-span-1 lg:col-span-2">
              <Hint id={`${id}-dates-hint`}>{t.datesHint}</Hint>
            </div>
          </div>
        )}
      </div>
      <ResultCard
        label={t.result}
        value={outcome?.amount ?? null}
        shown={outcome ? format.money(outcome.amount) : ""}
        inputs={inputs}
        problem={problem}
        problemId={`${id}-problem`}
        link={link}
      >
        {!outcome && !problem && <p className="border-t pt-5 text-pretty text-muted-foreground">{ready ? t.outside : missing}</p>}
        {outcome && (
          <>
            <Breakdown money={format.money} rows={outcome.rows} />
            <div className="grid gap-2 text-sm text-pretty text-muted-foreground">
              {outcome.notes.map((note) => (
                <p key={note}>{note}</p>
              ))}
            </div>
          </>
        )}
      </ResultCard>
    </div>
  );
}
