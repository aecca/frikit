import type { ReactNode } from "react";
import { readAmount } from "~/components/pay-result";
import type { Item } from "~/lib/argentina-labor";
import type { ArgentinaForm } from "./link";
import { type ArgentinaReason, argentina, asksRegistration, settleArgentina } from "./logic";
import { AmountField, Check, Choice, type CommonTexts, Dates, dateOrNull, type Formats, Outcome, spanText } from "./parts";

export type ArgentinaTexts = {
  reasons: Record<ArgentinaReason, string>;
  reasonHints: Record<ArgentinaReason, string>;
  noticeGiven: string;
  unregistered: string;
  unregisteredHint: string;
  salary: string;
  best: string;
  bestHint: (months: number) => string;
  cap: string;
  capHint: string;
  semester: string;
  semesterHint: string;
  pendingDays: string;
  pendingHint: string;
  severance: (months: number, base: string) => string;
  notice: (months: number) => string;
  noticeSac: (divisor: number) => string;
  integration: (days: number) => string;
  integrationSac: (divisor: number) => string;
  workedDays: (days: number, of: number) => string;
  sac: (days: number, of: number) => string;
  vacations: (days: string) => string;
  pendingVacations: (days: string) => string;
  probation: (months: number) => string;
  capped: (amount: string) => string;
  floored: (percent: string, amount: string) => string;
  workerNotice: (days: number) => string;
  gross: string;
};

export function argentinaAsks(form: ArgentinaForm, today: string) {
  const start = dateOrNull(form.start);
  const end = dateOrNull(form.end ?? today);
  return { registration: start !== null && end !== null && asksRegistration(form.reason, start, end) };
}

function itemLabel(t: ArgentinaTexts, format: Formats, item: Item) {
  const days = item.days ?? 0;
  if (item.concept === "severance") return t.severance(item.months ?? 0, format.money(item.base));
  if (item.concept === "notice") return t.notice(item.months ?? 0);
  if (item.concept === "noticeSac") return t.noticeSac(item.divisor ?? 0);
  if (item.concept === "integration") return t.integration(days);
  if (item.concept === "integrationSac") return t.integrationSac(item.divisor ?? 0);
  if (item.concept === "workedDays") return t.workedDays(days, item.periodDays ?? 0);
  if (item.concept === "sac") return t.sac(days, item.periodDays ?? 0);
  if (item.concept === "vacations") return t.vacations(format.number(days));
  return t.pendingVacations(format.number(days));
}

export function Argentina({
  id,
  t,
  form,
  set,
  today,
  locale,
  format,
  list,
  link,
  picker,
}: {
  id: string;
  t: CommonTexts & { AR: ArgentinaTexts };
  form: ArgentinaForm;
  set: (change: Partial<ArgentinaForm>) => void;
  today: string;
  locale: string;
  format: Formats;
  list: Intl.ListFormat;
  link: string;
  picker: ReactNode;
}) {
  const a = t.AR;
  const problemId = `${id}-problem`;
  const endText = form.end ?? today;
  const start = dateOrNull(form.start);
  const end = dateOrNull(endText);
  const salary = readAmount(form.salary, locale);
  const best = readAmount(form.best, locale);
  const cap = readAmount(form.cap, locale);
  const semester = readAmount(form.semester, locale);
  const pendingDays = readAmount(form.pendingDays, locale);
  const dismissal = form.reason === "dismissal";
  const reversed = start !== null && end !== null && end < start;
  const early = end !== null && end < argentina.firstDay;
  const invalid = [salary, semester, pendingDays, ...(dismissal ? [best, cap] : [])].some((reading) => reading.invalid);
  const asks = argentinaAsks(form, today);
  const result =
    start && end && !reversed && !early && !invalid && salary.value !== null
      ? settleArgentina({
          reason: form.reason,
          start,
          end,
          salary: salary.value,
          bestSalary: dismissal ? best.value : null,
          semesterSalary: semester.value,
          cap: dismissal ? cap.value : null,
          noticeGiven: form.noticeGiven,
          unregistered: asks.registration && form.unregistered,
          pendingVacationDays: pendingDays.value ?? 0,
        })
      : null;
  const problem = invalid ? t.invalid : reversed ? t.order : early ? t.early(format.dayMonthYear(argentina.firstDay)) : null;
  const reasonItems = argentina.reasons.map((value) => ({ value, label: a.reasons[value] }));
  const severance = result?.severance ?? null;
  const rows = result ? result.items.filter((item) => item.amount > 0).map((item) => ({ label: itemLabel(a, format, item), value: item.amount })) : [];
  const notes = result
    ? [
        t.service(spanText(t, list, result.service)),
        ...(dismissal && result.probation ? [a.probation(argentina.probationMonths)] : []),
        ...(severance?.floored
          ? [a.floored(`${format.number(argentina.severance.capFloor)} %`, format.money(severance.base))]
          : severance?.capped
            ? [a.capped(format.money(severance.base))]
            : []),
        ...(!dismissal && !result.probation ? [a.workerNotice(argentina.workerNoticeDays)] : []),
        a.gross,
      ]
    : [];
  const inputs = [`${id}-reason`, `${id}-start`, `${id}-end`, `${id}-salary`, ...(dismissal ? [`${id}-best`, `${id}-cap`] : []), `${id}-semester`, `${id}-pending`];

  return (
    <>
      <div className="grid content-start gap-6">
        {picker}
        <Choice
          id={`${id}-reason`}
          label={t.reason}
          value={form.reason}
          options={reasonItems}
          hint={a.reasonHints[form.reason]}
          onChange={(reason) => set({ reason })}
        />
        <Dates
          id={id}
          t={t}
          start={form.start}
          end={endText}
          firstDay={argentina.firstDay}
          wrong={{ start: reversed, end: reversed || early }}
          onStart={(value) => set({ start: value })}
          onEnd={(value) => set({ end: value })}
        />
        {asks.registration && (
          <Check
            id={`${id}-unregistered`}
            label={a.unregistered}
            hint={a.unregisteredHint}
            checked={form.unregistered}
            onChange={(unregistered) => set({ unregistered })}
          />
        )}
        {dismissal && <Check id={`${id}-notice`} label={a.noticeGiven} checked={form.noticeGiven} onChange={(noticeGiven) => set({ noticeGiven })} />}
        <AmountField id={`${id}-salary`} label={a.salary} value={form.salary} invalid={salary.invalid} problemId={problemId} onChange={(value) => set({ salary: value })} />
        {dismissal && (
          <AmountField
            id={`${id}-best`}
            label={a.best}
            hint={a.bestHint(argentina.severance.variableMonths)}
            value={form.best}
            invalid={best.invalid}
            problemId={problemId}
            onChange={(value) => set({ best: value })}
          />
        )}
        {dismissal && (
          <AmountField
            id={`${id}-cap`}
            label={a.cap}
            hint={a.capHint}
            value={form.cap}
            invalid={cap.invalid}
            problemId={problemId}
            onChange={(value) => set({ cap: value })}
          />
        )}
        <AmountField
          id={`${id}-semester`}
          label={a.semester}
          hint={a.semesterHint}
          value={form.semester}
          invalid={semester.invalid}
          problemId={problemId}
          onChange={(value) => set({ semester: value })}
        />
        <AmountField
          id={`${id}-pending`}
          label={a.pendingDays}
          hint={a.pendingHint}
          value={form.pendingDays}
          invalid={pendingDays.invalid}
          problemId={problemId}
          onChange={(value) => set({ pendingDays: value })}
        />
      </div>
      <Outcome
        id={id}
        t={t}
        total={result?.total ?? null}
        money={format.money}
        inputs={inputs.join(" ")}
        problem={problem}
        link={link}
        rows={rows}
        notes={notes}
      />
    </>
  );
}
