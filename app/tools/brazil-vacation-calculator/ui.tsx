import { useId, useMemo, useState } from "react";
import { NumberField } from "~/components/number-field";
import { Breakdown, ResultCard, readAmount, usePayFormats } from "~/components/pay-result";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useMessages } from "~/i18n/context";
import { dependentDeduction, thirteenthRules, vacationRules } from "~/lib/brazil-labor";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { readCount } from "../thirteenth-salary-calculator/link";
import { type Form, formFrom, initial, linkFields } from "./link";
import { mostAbsences, sellableDays, vacationDays, vacationPay } from "./logic";

export type Texts = {
  salary: string;
  variable: string;
  variableHint: string;
  absences: string;
  absencesHint: (upTo: number) => string;
  sold: string;
  soldHint: (most: number, days: number) => string;
  start: string;
  startHint: (days: number) => string;
  dependents: string;
  dependentsHint: (amount: string) => string;
  advance: string;
  advanceHint: (month: string) => string;
  missing: string;
  invalid: string;
  whole: string;
  noVacation: (most: number) => string;
  tooMany: (most: number) => string;
  result: string;
  vacation: (days: number) => string;
  bonus: string;
  abono: (days: number) => string;
  abonoBonus: string;
  advanceRow: string;
  inss: string;
  irrf: string;
  total: string;
  dates: (start: string, end: string, payBy: string) => string;
  payBy: (days: number) => string;
  abonoTaxes: string;
  abonoRequest: (days: number) => string;
  advanceTaxes: string;
  taxes: string;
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

export default function BrazilVacationCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["brazil-vacation-calculator"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const format = usePayFormats(lang, locale, "R$ ");
  const [form, setForm] = useState<Form>(initial);
  const set = (change: Partial<Form>) => setForm((current) => ({ ...current, ...change }));
  const advanceMonth = useMemo(
    () => new Intl.DateTimeFormat(lang, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, thirteenthRules.vacationAdvanceMonth - 1, 1))),
    [lang],
  );

  const salary = readAmount(form.salary, locale);
  const variable = readAmount(form.variable, locale);
  const absences = readCount(form.absences, locale);
  const sold = readCount(form.sold, locale);
  const dependents = readCount(form.dependents, locale);
  const start = dateOrNull(form.start);
  const invalid = salary.invalid || variable.invalid;
  const notWhole = absences.invalid || sold.invalid || dependents.invalid;
  const days = vacationDays(absences.value ?? 0);
  const noVacation = days === 0;
  const shownDays = noVacation ? vacationDays(0) : days;
  const sellable = sellableDays(shownDays);
  const tooMany = !noVacation && (sold.value ?? 0) > sellable;
  const problem = invalid
    ? t.invalid
    : notWhole
      ? t.whole
      : noVacation
        ? t.noVacation(mostAbsences)
        : tooMany
          ? t.tooMany(sellable)
          : null;
  const result =
    salary.value !== null && !problem
      ? vacationPay({
          salary: salary.value,
          variable: variable.value ?? 0,
          absences: absences.value ?? 0,
          soldDays: sold.value ?? 0,
          advance: form.advance,
          dependents: dependents.value ?? 0,
          start,
        })
      : null;
  const link = useLinkState({ lang, fields: linkFields, values: form, defaults: initial, apply: (found) => setForm(formFrom(found)) });

  const rows = result
    ? [
        { label: t.vacation(result.restDays), value: result.vacation },
        { label: t.bonus, value: result.bonus },
        ...(result.soldDays > 0
          ? [
              { label: t.abono(result.soldDays), value: result.abono },
              { label: t.abonoBonus, value: result.abonoBonus },
            ]
          : []),
        ...(result.advance > 0 ? [{ label: t.advanceRow, value: result.advance }] : []),
        { label: t.inss, value: minus(result.inss) },
        { label: t.irrf, value: minus(result.irrf) },
        { label: t.total, value: result.total, strong: true },
      ]
    : [];
  const notes = result
    ? [
        result.start && result.end && result.payBy
          ? t.dates(format.dayMonthYear(result.start), format.dayMonthYear(result.end), format.dayMonthYear(result.payBy))
          : t.payBy(vacationRules.payDaysBefore),
        t.taxes,
        ...(result.soldDays > 0 ? [t.abonoTaxes, t.abonoRequest(vacationRules.abonoRequestDays)] : []),
        ...(result.advance > 0 ? [t.advanceTaxes] : []),
      ]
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
          <Label htmlFor={`${id}-absences`}>{t.absences}</Label>
          <NumberField
            id={`${id}-absences`}
            inputMode="numeric"
            value={form.absences}
            onChange={(value) => set({ absences: value })}
            aria-invalid={absences.invalid || noVacation || undefined}
            aria-describedby={absences.invalid || noVacation ? `${id}-problem ${id}-absences-hint` : `${id}-absences-hint`}
            className="w-full text-left"
          />
          <Hint id={`${id}-absences-hint`}>{t.absencesHint(vacationRules.daysByAbsences[0].upTo)}</Hint>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-sold`}>{t.sold}</Label>
          <NumberField
            id={`${id}-sold`}
            inputMode="numeric"
            value={form.sold}
            onChange={(value) => set({ sold: value })}
            aria-invalid={sold.invalid || tooMany || undefined}
            aria-describedby={sold.invalid || tooMany ? `${id}-problem ${id}-sold-hint` : `${id}-sold-hint`}
            className="w-full text-left"
          />
          <Hint id={`${id}-sold-hint`}>{t.soldHint(sellable, shownDays)}</Hint>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-start`}>{t.start}</Label>
          <Input
            id={`${id}-start`}
            type="date"
            value={form.start}
            onChange={(event) => set({ start: event.target.value })}
            aria-describedby={`${id}-start-hint`}
            className="w-full tabular-nums"
          />
          <Hint id={`${id}-start-hint`}>{t.startHint(vacationRules.payDaysBefore)}</Hint>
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
        <div className="grid gap-2">
          <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
            <Checkbox
              className="mt-0.5"
              checked={form.advance}
              onCheckedChange={(checked) => set({ advance: checked === true })}
              aria-describedby={`${id}-advance-hint`}
            />
            {t.advance}
          </Label>
          <Hint id={`${id}-advance-hint`}>{t.advanceHint(advanceMonth)}</Hint>
        </div>
      </div>
      <ResultCard
        label={t.result}
        value={result?.total ?? null}
        shown={result ? format.money(result.total) : ""}
        inputs={`${id}-salary ${id}-variable ${id}-absences ${id}-sold ${id}-start ${id}-dependents`}
        problem={problem}
        problemId={`${id}-problem`}
        link={link}
      >
        {!result && !problem && <p className="border-t pt-5 text-pretty text-muted-foreground">{t.missing}</p>}
        {result && (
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
