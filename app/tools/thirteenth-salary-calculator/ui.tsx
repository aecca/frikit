import { useId, useState } from "react";
import { NumberField } from "~/components/number-field";
import { Breakdown, ResultCard, readAmount, usePayFormats, useToday } from "~/components/pay-result";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useMessages } from "~/i18n/context";
import { dependentDeduction, thirteenthRules } from "~/lib/brazil-labor";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Form, formFrom, initial, linkFields, readCount } from "./link";
import { hiredOn, startsAfter, thirteenth } from "./logic";

export type Texts = {
  salary: string;
  variable: string;
  variableHint: string;
  start: string;
  startHint: (year: number, days: number) => string;
  dependents: string;
  dependentsHint: (amount: string) => string;
  missing: string;
  invalid: string;
  whole: string;
  late: (date: string) => string;
  none: (days: number) => string;
  result: (year: number) => string;
  first: (date: string) => string;
  second: (date: string) => string;
  gross: (months: number) => string;
  inss: string;
  irrf: string;
  net: string;
  taxes: string;
  hired: (date: string, days: number) => string;
};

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

function minus(value: number) {
  return value > 0 ? -value : 0;
}

export default function ThirteenthSalaryCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["thirteenth-salary-calculator"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const format = usePayFormats(lang, locale, "R$ ");
  const year = Number(useToday().slice(0, 4));
  const [form, setForm] = useState<Form>(initial);
  const set = (change: Partial<Form>) => setForm((current) => ({ ...current, ...change }));

  const salary = readAmount(form.salary, locale);
  const variable = readAmount(form.variable, locale);
  const dependents = readCount(form.dependents, locale);
  const start = dateOrNull(form.start);
  const late = startsAfter(year, start);
  const invalid = salary.invalid || variable.invalid;
  const result =
    salary.value !== null && !invalid && !dependents.invalid && !late
      ? thirteenth({ year, start, salary: salary.value, variable: variable.value ?? 0, dependents: dependents.value ?? 0 })
      : null;
  const shown = result && result.months > 0 ? result : null;
  const problem = invalid
    ? t.invalid
    : dependents.invalid
      ? t.whole
      : late
        ? t.late(format.dayMonthYear(`${year}-12-31`))
        : result && !shown
          ? t.none(thirteenthRules.minDaysInMonth)
          : null;
  const link = useLinkState({ lang, fields: linkFields, values: form, defaults: initial, apply: (found) => setForm(formFrom(found)) });

  const installments = shown
    ? [
        { label: t.first(format.dayMonth(shown.first.payBy)), value: shown.first.amount },
        { label: t.second(format.dayMonth(shown.second.payBy)), value: shown.second.amount },
      ]
    : [];
  const rows = shown
    ? [
        { label: t.gross(shown.months), value: shown.gross },
        { label: t.inss, value: minus(shown.inss) },
        { label: t.irrf, value: minus(shown.irrf) },
        { label: t.net, value: shown.net, strong: true },
      ]
    : [];
  const notes = shown
    ? [t.taxes, ...(hiredOn(year, start) ? [t.hired(format.dayMonth(shown.first.payBy), thirteenthRules.advanceMinDaysInMonth)] : [])]
    : [];

  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-12">
      <div className="grid content-start gap-6">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-salary`}>{t.salary}</Label>
          <NumberField
            id={`${id}-salary`}
            value={form.salary}
            onChange={(value) => set({ salary: value })}
            aria-invalid={salary.invalid || undefined}
            aria-describedby={salary.invalid ? `${id}-problem` : undefined}
            className="w-full text-left"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-variable`}>{t.variable}</Label>
          <NumberField
            id={`${id}-variable`}
            value={form.variable}
            onChange={(value) => set({ variable: value })}
            aria-invalid={variable.invalid || undefined}
            aria-describedby={variable.invalid ? `${id}-problem ${id}-variable-hint` : `${id}-variable-hint`}
            className="w-full text-left"
          />
          <Hint id={`${id}-variable-hint`}>{t.variableHint}</Hint>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-start`}>{t.start}</Label>
          <Input
            id={`${id}-start`}
            type="date"
            max={`${year}-12-31`}
            value={form.start}
            onChange={(event) => set({ start: event.target.value })}
            aria-invalid={late || undefined}
            aria-describedby={late ? `${id}-problem ${id}-start-hint` : `${id}-start-hint`}
            className="w-full tabular-nums"
          />
          <Hint id={`${id}-start-hint`}>{t.startHint(year, thirteenthRules.minDaysInMonth)}</Hint>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-dependents`}>{t.dependents}</Label>
          <NumberField
            id={`${id}-dependents`}
            inputMode="numeric"
            value={form.dependents}
            onChange={(value) => set({ dependents: value })}
            aria-invalid={dependents.invalid || undefined}
            aria-describedby={dependents.invalid ? `${id}-problem ${id}-dependents-hint` : `${id}-dependents-hint`}
            className="w-full text-left"
          />
          <Hint id={`${id}-dependents-hint`}>{t.dependentsHint(format.money(dependentDeduction))}</Hint>
        </div>
      </div>
      <ResultCard
        label={t.result(year)}
        value={shown?.net ?? null}
        shown={shown ? format.money(shown.net) : ""}
        inputs={`${id}-salary ${id}-variable ${id}-start ${id}-dependents`}
        problem={problem}
        problemId={`${id}-problem`}
        link={link}
      >
        {!shown && !problem && <p className="border-t pt-5 text-pretty text-muted-foreground">{t.missing}</p>}
        {shown && (
          <>
            <Breakdown money={format.money} rows={installments} />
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
