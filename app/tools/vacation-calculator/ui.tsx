import { useId, useMemo, useState } from "react";
import { NumberField } from "~/components/number-field";
import { Breakdown, ResultCard, readAmount, usePayFormats, useToday } from "~/components/pay-result";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { CountrySelect } from "~/components/country-select";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import type { DaysPerWeek, Span } from "~/lib/argentina-labor";
import { useBrowserValue } from "~/lib/browser";
import { visitorCountry } from "~/lib/country";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import type { Pay } from "~/lib/uruguay-labor";
import { type ArgentinaForm, type Forms, formsFrom, linkFields, linkValues, type MexicoForm, samples, type UruguayForm, yearFrom } from "./link";
import {
  argentinaRules,
  argentinaVacations,
  type Country,
  countries,
  daysPerMonth,
  defaultYear,
  lastDayOf,
  maximumPremium,
  mexicoVacations,
  minimumPremium,
  type PayKind,
  payKinds,
  perWeekOptions,
  uruguayRules,
  uruguayVacations,
  weeks,
  yearsFor,
} from "./logic";

export type Texts = {
  country: string;
  start: string;
  year: Record<Country, string>;
  yearHint: Record<Country, string>;
  salary: Record<Country, string>;
  salaryHint: Record<Country, (divisor: string) => string>;
  week: string;
  weeks: Record<DaysPerWeek, string>;
  rate: string;
  rateHint: (minimum: string) => string;
  missing: string;
  invalid: string;
  beforeStart: string;
  rateRange: (minimum: string, maximum: string) => string;
  result: string;
  total: string;
  years: (count: number) => string;
  months: (count: number) => string;
  days: (count: number) => string;
  AR: {
    dayPay: string;
    vacations: (days: number) => string;
    seniority: (span: string, days: number) => string;
    enough: (worked: string, business: string, minimum: string) => string;
    short: (worked: string, business: string, minimum: string, per: string) => string;
    gross: string;
  };
  MX: {
    daily: string;
    vacations: (days: number) => string;
    premium: (rate: string) => string;
    exempt: string;
    taxed: string;
    anniversary: (years: string, date: string, days: number) => string;
    first: (date: string) => string;
    exemptNote: (days: string, amount: string) => string;
    minimumWage: (rate: string) => string;
    borderWage: (rate: string) => string;
    gross: string;
  };
  UY: {
    kind: string;
    kinds: Record<PayKind, string>;
    wage: string;
    wageHint: string;
    perWeek: string;
    worked: string;
    workedHint: (weeks: string) => string;
    children: string;
    spouse: string;
    householdHint: string;
    wholeChildren: string;
    dayPay: string;
    leave: (days: string, count: number) => string;
    vacationPay: string;
    seniority: (span: string, days: number) => string;
    share: (worked: string, days: string) => string;
    counted: (worked: string, days: string) => string;
    estimated: (worked: string, perWeek: string, weeks: string, days: string) => string;
    net: (percent: string, net: string, rate: string) => string;
    gross: string;
  };
};

type Format = ReturnType<typeof usePayFormats>;

type Row = { label: string; value: number; strong?: boolean };

type Outcome = { total: number | null; rows: Row[]; extra: Row[]; notes: string[]; message: string | null; problem: string | null };

type Context = { t: Texts; format: Format; locale: string; span: (span: Span) => string; start: string | null; year: number; today: string };

const empty: Outcome = { total: null, rows: [], extra: [], notes: [], message: null, problem: null };

function detectedCountry(): Country {
  const country = visitorCountry();
  return countries.find((item) => item === country) ?? "MX";
}

function dateOrNull(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function percent(format: Format, value: number) {
  return `${format.number(value)} %`;
}

function argentinaOutcome({ t, format, locale, span, start, year }: Context, form: ArgentinaForm): Outcome {
  const salary = readAmount(form.salary, locale);
  if (salary.invalid) return { ...empty, problem: t.invalid };
  if (!start || salary.value === null) return { ...empty, message: t.missing };
  if (start > lastDayOf(year)) return { ...empty, problem: t.beforeStart };
  const result = argentinaVacations({ start, year, monthlySalary: salary.value, daysPerWeek: form.week });
  const worked = [format.number(result.workedDays), format.number(result.businessDays), format.number(result.minimumDays)] as const;
  const requirement = result.complete ? t.AR.enough(...worked) : t.AR.short(...worked, format.number(argentinaRules.workedDaysPerDay));
  return {
    ...empty,
    total: result.total,
    rows: [
      { label: t.AR.dayPay, value: result.dayPay },
      { label: t.AR.vacations(result.days), value: result.total, strong: true },
    ],
    notes: [t.AR.seniority(span(result.seniority), result.fullDays), ...(result.startsDuring ? [requirement] : []), t.AR.gross],
  };
}

function mexicoOutcome({ t, format, locale, start, year }: Context, form: MexicoForm): Outcome {
  const salary = readAmount(form.salary, locale);
  const rate = readAmount(form.rate, locale);
  if (salary.invalid || rate.invalid) return { ...empty, problem: t.invalid };
  const premiumRate = rate.value ?? minimumPremium;
  if (premiumRate < minimumPremium || premiumRate > maximumPremium) {
    return { ...empty, problem: t.rateRange(format.number(minimumPremium), format.number(maximumPremium)) };
  }
  if (!start || salary.value === null) return { ...empty, message: t.missing };
  const result = mexicoVacations({ start, year, monthlySalary: salary.value, premiumRate });
  if (result.yearsOfService < 1) return { ...empty, message: t.MX.first(format.dayMonthYear(result.firstAnniversary)) };
  return {
    ...empty,
    total: result.total,
    rows: [
      { label: t.MX.daily, value: result.dayPay },
      { label: t.MX.vacations(result.days), value: result.pay },
      { label: t.MX.premium(percent(format, result.premiumRate)), value: result.premium },
      { label: t.total, value: result.total, strong: true },
    ],
    extra: [
      { label: t.MX.exempt, value: result.exempt },
      { label: t.MX.taxed, value: result.taxed },
    ],
    notes: [
      t.MX.anniversary(t.years(result.yearsOfService), format.dayMonthYear(result.anniversary), result.days),
      t.MX.exemptNote(format.number(result.exemptDays), format.money(result.exemptLimit)),
      ...(result.minimumWage === "general"
        ? [t.MX.minimumWage(percent(format, minimumPremium))]
        : result.minimumWage === "border"
          ? [t.MX.borderWage(percent(format, minimumPremium))]
          : []),
      t.MX.gross,
    ],
  };
}

function readChildren(text: string, locale: string) {
  const children = readAmount(text, locale);
  return { invalid: children.invalid, fraction: children.value !== null && !Number.isInteger(children.value), value: children.value ?? 0 };
}

function uruguayOutcome({ t, format, locale, span, start, year, today }: Context, form: UruguayForm): Outcome {
  const monthly = form.kind === "monthly";
  const salary = readAmount(monthly ? form.salary : form.wage, locale);
  const worked = readAmount(monthly ? "" : form.worked, locale);
  const children = readChildren(form.children, locale);
  if (salary.invalid || worked.invalid || children.invalid) return { ...empty, problem: t.invalid };
  if (children.fraction) return { ...empty, problem: t.UY.wholeChildren };
  if (!start || salary.value === null) return { ...empty, message: t.missing };
  if (start > lastDayOf(year)) return { ...empty, problem: t.beforeStart };
  const pay: Pay = monthly ? { kind: "monthly", salary: salary.value, variable: 0 } : { kind: "daily", wage: salary.value, variable: 0, daysPerWeek: form.perWeek };
  const result = uruguayVacations({ start, year, pay, workedDays: worked.value, children: children.value, spouse: form.spouse, date: today });
  const days = format.number(result.days);
  const jornales = result.jornales === null ? null : format.number(result.jornales);
  const weeksPerMonth = format.number(uruguayRules.dayWorker.weeksPerMonth);
  const share = result.startsDuring ? [t.UY.share(span({ years: 0, ...result.worked }), days)] : [];
  const earned =
    jornales === null ? share : [result.estimated ? t.UY.estimated(jornales, format.number(form.perWeek), weeksPerMonth, days) : t.UY.counted(jornales, days)];
  return {
    ...empty,
    total: result.total,
    rows: [
      { label: t.UY.dayPay, value: result.dayPay },
      { label: t.UY.leave(days, result.days), value: result.leavePay },
      { label: t.UY.vacationPay, value: result.vacationPay },
      { label: t.total, value: result.total, strong: true },
    ],
    notes: [
      t.UY.seniority(span(result.service), result.entitlement.total),
      ...earned,
      t.UY.net(percent(format, result.vacationPercent), format.money(result.netDayPay), percent(format, result.discount.rate)),
      t.UY.gross,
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

function described(id: string, hint: string, invalid: boolean) {
  return invalid ? `${id}-problem ${hint}` : hint;
}

type AmountFieldProps = { id: string; field: string; label: string; hint: string; value: string; invalid: boolean; onChange: (value: string) => void };

function AmountField({ id, field, label, hint, value, invalid, onChange }: AmountFieldProps) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={`${id}-${field}`}>{label}</Label>
      <NumberField
        id={`${id}-${field}`}
        value={value}
        onChange={onChange}
        aria-invalid={invalid || undefined}
        aria-describedby={described(id, `${id}-${field}-hint`, invalid)}
        className="w-full text-left"
      />
      <Hint id={`${id}-${field}-hint`}>{hint}</Hint>
    </div>
  );
}

type ChoiceProps<Value extends string> = {
  id: string;
  field: string;
  label: string;
  value: Value;
  options: { value: Value; label: string }[];
  onChange: (value: Value) => void;
};

function Choice<Value extends string>({ id, field, label, value, options, onChange }: ChoiceProps<Value>) {
  return (
    <div className="grid gap-2">
      <span id={`${id}-${field}-label`} className="text-sm font-medium">
        {label}
      </span>
      <SegmentedControl id={`${id}-${field}`} aria-labelledby={`${id}-${field}-label`} value={value} onValueChange={onChange} options={options} />
    </div>
  );
}

type FieldsProps<Form> = { id: string; t: Texts; form: Form; locale: string; format: Format; onChange: (change: Partial<Form>) => void };

function ArgentinaFields({ id, t, form, locale, format, onChange }: FieldsProps<ArgentinaForm>) {
  return (
    <>
      <AmountField
        id={id}
        field="salary"
        label={t.salary.AR}
        hint={t.salaryHint.AR(format.number(argentinaRules.payDivisor))}
        value={form.salary}
        invalid={readAmount(form.salary, locale).invalid}
        onChange={(salary) => onChange({ salary })}
      />
      <Choice
        id={id}
        field="week"
        label={t.week}
        value={String(form.week)}
        options={weeks.map((option) => ({ value: String(option), label: t.weeks[option] }))}
        onChange={(value) => onChange({ week: weeks.find((option) => String(option) === value) ?? form.week })}
      />
    </>
  );
}

function MexicoFields({ id, t, form, locale, format, onChange }: FieldsProps<MexicoForm>) {
  const rate = readAmount(form.rate, locale);
  const outside = rate.value !== null && (rate.value < minimumPremium || rate.value > maximumPremium);
  return (
    <>
      <AmountField
        id={id}
        field="salary"
        label={t.salary.MX}
        hint={t.salaryHint.MX(format.number(daysPerMonth))}
        value={form.salary}
        invalid={readAmount(form.salary, locale).invalid}
        onChange={(salary) => onChange({ salary })}
      />
      <AmountField
        id={id}
        field="rate"
        label={t.rate}
        hint={t.rateHint(format.number(minimumPremium))}
        value={form.rate}
        invalid={rate.invalid || outside}
        onChange={(rate) => onChange({ rate })}
      />
    </>
  );
}

function UruguayFields({ id, t, form, locale, format, onChange }: FieldsProps<UruguayForm>) {
  const children = readChildren(form.children, locale);
  const childrenInvalid = children.invalid || children.fraction;
  return (
    <>
      <Choice
        id={id}
        field="kind"
        label={t.UY.kind}
        value={form.kind}
        options={payKinds.map((kind) => ({ value: kind, label: t.UY.kinds[kind] }))}
        onChange={(kind) => onChange({ kind })}
      />
      {form.kind === "monthly" ? (
        <AmountField
          id={id}
          field="salary"
          label={t.salary.UY}
          hint={t.salaryHint.UY(format.number(uruguayRules.leave.monthDays))}
          value={form.salary}
          invalid={readAmount(form.salary, locale).invalid}
          onChange={(salary) => onChange({ salary })}
        />
      ) : (
        <>
          <AmountField
            id={id}
            field="salary"
            label={t.UY.wage}
            hint={t.UY.wageHint}
            value={form.wage}
            invalid={readAmount(form.wage, locale).invalid}
            onChange={(wage) => onChange({ wage })}
          />
          <Choice
            id={id}
            field="per-week"
            label={t.UY.perWeek}
            value={String(form.perWeek)}
            options={perWeekOptions.map((option) => ({ value: String(option), label: format.number(option) }))}
            onChange={(value) => onChange({ perWeek: perWeekOptions.find((option) => String(option) === value) ?? form.perWeek })}
          />
          <AmountField
            id={id}
            field="worked"
            label={t.UY.worked}
            hint={t.UY.workedHint(format.number(uruguayRules.dayWorker.weeksPerMonth))}
            value={form.worked}
            invalid={readAmount(form.worked, locale).invalid}
            onChange={(worked) => onChange({ worked })}
          />
        </>
      )}
      <div className="grid gap-2">
        <Label htmlFor={`${id}-children`}>{t.UY.children}</Label>
        <NumberField
          id={`${id}-children`}
          value={form.children}
          onChange={(value) => onChange({ children: value })}
          aria-invalid={childrenInvalid || undefined}
          aria-describedby={described(id, `${id}-household-hint`, childrenInvalid)}
          className="w-full text-left"
        />
      </div>
      <div className="grid gap-2">
        <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
          <Checkbox className="mt-0.5" checked={form.spouse} onCheckedChange={(checked) => onChange({ spouse: checked === true })} />
          {t.UY.spouse}
        </Label>
        <Hint id={`${id}-household-hint`}>{t.UY.householdHint}</Hint>
      </div>
    </>
  );
}

function detailsOf(country: Country, forms: Forms) {
  if (country === "AR") return ["salary", "week"];
  if (country === "MX") return ["salary", "rate"];
  return forms.UY.kind === "monthly" ? ["kind", "salary", "children"] : ["kind", "salary", "per-week", "worked", "children"];
}

export default function VacationCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["vacation-calculator"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const today = useToday();
  const detected = useBrowserValue(detectedCountry, "MX");
  const [chosen, setChosen] = useState<Country | null>(null);
  const [startText, setStartText] = useState("");
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const [forms, setForms] = useState<Forms>(samples);
  const country = chosen ?? detected;
  const format = usePayFormats(lang, locale, "$");
  const list = useMemo(() => new Intl.ListFormat(lang, { type: "conjunction" }), [lang]);
  const regions = useMemo(() => new Intl.DisplayNames([lang], { type: "region" }), [lang]);
  const thisYear = Number(today.slice(0, 4));
  const years = yearsFor(country, thisYear);
  const year = pickedYear !== null && years.includes(pickedYear) ? pickedYear : defaultYear(country, thisYear);
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues(country, startText, year, forms),
    defaults: linkValues(detected, "", defaultYear(detected, thisYear), samples),
    apply: (found) => {
      const linked = found.country ?? detectedCountry();
      setChosen(found.country ?? null);
      setStartText(found.start ?? "");
      setPickedYear(yearFrom(found));
      setForms(formsFrom(found, linked));
    },
  });

  function span(value: Span) {
    const pieces = [value.years ? t.years(value.years) : "", value.months ? t.months(value.months) : "", value.days ? t.days(value.days) : ""].filter(Boolean);
    return pieces.length ? list.format(pieces) : t.days(0);
  }

  function change<Key extends Country>(key: Key) {
    return (update: Partial<Forms[Key]>) => setForms((current) => ({ ...current, [key]: { ...current[key], ...update } }));
  }

  const start = dateOrNull(startText);
  const context: Context = { t, format, locale, span, start, year, today };
  const outcome = country === "AR" ? argentinaOutcome(context, forms.AR) : country === "MX" ? mexicoOutcome(context, forms.MX) : uruguayOutcome(context, forms.UY);
  const late = start !== null && start > lastDayOf(year) && country !== "MX";
  const countryItems = countries.map((value) => ({ value, label: regions.of(value) ?? value }));
  const inputs = ["start", "year", ...detailsOf(country, forms)].map((field) => `${id}-${field}`).join(" ");
  const shared = { id, t, locale, format };

  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-12">
      <div className="grid content-start gap-6">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-country`}>{t.country}</Label>
          <CountrySelect id={`${id}-country`} value={country} options={countryItems} onChange={setChosen} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-start`}>{t.start}</Label>
          <Input
            id={`${id}-start`}
            type="date"
            value={startText}
            onChange={(event) => setStartText(event.target.value)}
            aria-invalid={late || undefined}
            aria-describedby={late ? `${id}-problem` : undefined}
            className="w-full tabular-nums"
          />
        </div>
        <div className="grid gap-2">
          <Choice
            id={id}
            field="year"
            label={t.year[country]}
            value={String(year)}
            options={years.map((option) => ({ value: String(option), label: String(option) }))}
            onChange={(value) => setPickedYear(Number(value))}
          />
          <Hint id={`${id}-year-hint`}>{t.yearHint[country]}</Hint>
        </div>
        {country === "AR" && <ArgentinaFields {...shared} form={forms.AR} onChange={change("AR")} />}
        {country === "MX" && <MexicoFields {...shared} form={forms.MX} onChange={change("MX")} />}
        {country === "UY" && <UruguayFields {...shared} form={forms.UY} onChange={change("UY")} />}
      </div>
      <ResultCard
        label={t.result}
        value={outcome.total}
        shown={outcome.total === null ? "" : format.money(outcome.total)}
        inputs={inputs}
        problem={outcome.problem}
        problemId={`${id}-problem`}
        link={link}
      >
        {outcome.message && <p className="border-t pt-5 text-pretty text-muted-foreground">{outcome.message}</p>}
        {outcome.rows.length > 0 && (
          <>
            <Breakdown money={format.money} rows={outcome.rows} />
            {outcome.extra.length > 0 && <Breakdown money={format.money} rows={outcome.extra} />}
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
