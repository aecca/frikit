import type { ReactNode } from "react";
import { ChevronRightIcon } from "~/components/icons";
import { readAmount } from "~/components/pay-result";
import type { Half } from "~/lib/uruguay-labor";
import { readCount, type UruguayForm } from "./link";
import { countedFrom, type Incidences, type PayKind, pendingHalf, type Special, settleUruguay, type UruguayReason, uruguay } from "./logic";
import { AmountField, Check, Choice, type CommonTexts, Dates, dateOrNull, type Formats, Hint, Outcome, type Row, spanText } from "./parts";

type SpecialKind = Exclude<Special, "none">;

export type UruguayTexts = {
  reasons: Record<UruguayReason, string>;
  reasonHints: Record<UruguayReason, string>;
  aguinaldoPaid: Record<Half, string>;
  aguinaldoPaidHint: string;
  payKind: string;
  payKinds: Record<PayKind, string>;
  salary: string;
  wage: string;
  daysPerWeek: string;
  weekRange: string;
  variable: string;
  variableHints: Record<PayKind, (months: number) => string>;
  domestic: string;
  domesticHint: (days: number) => string;
  special: string;
  specials: Record<Special, string>;
  specialHints: { illness: (times: number) => string; accident: (times: number) => string; pregnancy: (months: number) => string; harassment: (months: number) => string };
  incidences: string;
  incidenceOptions: Record<Incidences, string>;
  incidencesHint: string;
  pendingDays: string;
  pendingHint: string;
  children: string;
  childrenHint: string;
  spouse: string;
  spouseHint: string;
  counted: string;
  countedHint: string;
  monthDays: string;
  halfDays: string;
  yearDays: string;
  countedFrom: (date: string) => string;
  wages: (count: string) => string;
  month: (worked: string) => string;
  leave: (year: string, days: string) => string;
  vacationPay: (year: string, days: string) => string;
  pendingLeave: (days: string) => string;
  pendingVacationPay: (days: string) => string;
  aguinaldo: (worked: string) => string;
  previousAguinaldo: Record<Half, string>;
  dismissal: (count: string, base: string) => string;
  specialItems: Record<SpecialKind, string>;
  misconduct: string;
  domesticShort: (days: number) => string;
  fewWages: (days: string) => string;
  capped: (limit: string) => string;
  fixedTerm: string;
  estimated: (days: string, weeks: string) => string;
  nominal: string;
};

export function uruguayPending(form: UruguayForm, today: string) {
  const start = dateOrNull(form.start);
  const end = dateOrNull(form.end ?? today);
  return start !== null && end !== null ? pendingHalf(start, end) : null;
}

function specialHint(u: UruguayTexts, kind: Special) {
  const { specials } = uruguay.rules;
  if (kind === "illness") return u.specialHints.illness(specials.illness.times);
  if (kind === "accident") return u.specialHints.accident(specials.accident.times);
  if (kind === "pregnancy") return u.specialHints.pregnancy(specials.pregnancy.months);
  if (kind === "harassment") return u.specialHints.harassment(specials.harassment.months);
  return undefined;
}

export function Uruguay({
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
  t: CommonTexts & { UY: UruguayTexts };
  form: UruguayForm;
  set: (change: Partial<UruguayForm>) => void;
  today: string;
  locale: string;
  format: Formats;
  list: Intl.ListFormat;
  link: string;
  picker: ReactNode;
}) {
  const u = t.UY;
  const problemId = `${id}-problem`;
  const endText = form.end ?? today;
  const start = dateOrNull(form.start);
  const end = dateOrNull(endText);
  const daily = form.payKind === "daily";
  const dismissal = form.reason === "dismissal";
  const pay = readAmount(daily ? form.wage : form.salary, locale);
  const week = readAmount(form.daysPerWeek, locale);
  const weekOut = daily && week.value !== null && (week.value < 1 || week.value > 7);
  const variable = readAmount(form.variable, locale);
  const pendingDays = readAmount(form.pendingDays, locale);
  const children = readCount(form.children, locale);
  const monthDays = readAmount(form.monthDays, locale);
  const halfDays = readAmount(form.halfDays, locale);
  const yearDays = readAmount(form.yearDays, locale);
  const reversed = start !== null && end !== null && end < start;
  const early = end !== null && end < uruguay.firstDay;
  const invalid = [pay, variable, pendingDays, children, ...(daily ? [week, monthDays, halfDays, yearDays] : [])].some((reading) => reading.invalid);
  const pending = start && end ? pendingHalf(start, end) : null;
  const from = start && end && !reversed ? countedFrom(start, end) : null;
  const result =
    start && end && !reversed && !early && !invalid && !weekOut && pay.value !== null && (!daily || week.value !== null)
      ? settleUruguay({
          reason: form.reason,
          start,
          end,
          payKind: form.payKind,
          pay: pay.value,
          variable: variable.value ?? 0,
          daysPerWeek: week.value ?? 0,
          domestic: form.domestic,
          special: form.special,
          incidences: form.incidences,
          pendingLeaveDays: pendingDays.value ?? 0,
          aguinaldoPaid: pending !== null && form.aguinaldoPaid,
          children: children.value ?? 0,
          spouse: form.spouse,
          monthDays: daily ? monthDays.value : null,
          halfDays: daily ? halfDays.value : null,
          yearDays: daily ? yearDays.value : null,
        })
      : null;
  const problem = invalid ? t.invalid : weekOut ? u.weekRange : reversed ? t.order : early ? t.early(format.dayMonthYear(uruguay.firstDay)) : null;
  const worked = (span: { months: number; days: number }, jornales: number | null, inDays: boolean) =>
    jornales !== null
      ? u.wages(format.number(jornales))
      : inDays
        ? t.days(span.months * uruguay.leave.monthDays + span.days)
        : spanText(t, list, { years: 0, ...span });
  const fired = result?.dismissal ?? null;
  const rows: Row[] = [];
  if (result) {
    const leaveYear = result.leave.to.slice(0, 4);
    const leaveDays = format.number(result.leave.days);
    const earlierDays = format.number(result.pendingLeave.days);
    const { current, lost, pending: unpaid, previous } = result.aguinaldo;
    rows.push(
      { label: u.month(worked(result.month.worked, result.month.jornales, true)), value: result.month.amount },
      { label: u.leave(leaveYear, leaveDays), value: result.leave.leavePay },
      { label: u.vacationPay(leaveYear, leaveDays), value: result.leave.vacationPay },
      { label: u.pendingLeave(earlierDays), value: result.pendingLeave.leavePay },
      { label: u.pendingVacationPay(earlierDays), value: result.pendingLeave.vacationPay },
      { label: u.aguinaldo(worked(current.worked, current.jornales, false)), value: lost ? 0 : current.amount },
    );
    if (unpaid && previous) rows.push({ label: u.previousAguinaldo[unpaid.half], value: previous.amount });
  }
  if (fired) {
    rows.push({ label: u.dismissal(daily ? u.wages(format.number(fired.days)) : t.months(fired.months), format.money(fired.base.total)), value: fired.common });
    const kind = fired.special.kind;
    if (kind !== "none") rows.push({ label: u.specialItems[kind], value: fired.special.amount });
  }
  const shownRows = rows.filter((row) => row.value > 0);
  const { rules } = uruguay;
  const atCap = fired !== null && fired.entitled && (daily ? fired.days >= rules.dayWorkerMaxDays : fired.months >= rules.dismissalMaxMonths);
  const estimates = daily && (dismissal || monthDays.value === null || halfDays.value === null || yearDays.value === null);
  const notes = result
    ? [
        t.service(spanText(t, list, result.service)),
        ...(result.aguinaldo.lost ? [u.misconduct] : []),
        ...(fired && !fired.entitled ? [form.domestic ? u.domesticShort(rules.domesticMinDays) : u.fewWages(format.number(rules.dayWorkerMinDays))] : []),
        ...(atCap ? [u.capped(daily ? u.wages(format.number(rules.dayWorkerMaxDays)) : t.months(rules.dismissalMaxMonths))] : []),
        ...(dismissal ? [u.fixedTerm] : []),
        ...(estimates ? [u.estimated(format.number(week.value ?? 0), format.number(uruguay.dayWorker.weeksPerMonth))] : []),
        u.nominal,
      ]
    : [];
  const reasonItems = uruguay.reasons.map((value) => ({ value, label: u.reasons[value] }));
  const kindItems = uruguay.payKinds.map((value) => ({ value, label: u.payKinds[value] }));
  const specialItems = uruguay.specials.map((value) => ({ value, label: u.specials[value] }));
  const incidenceItems = uruguay.incidenceOptions.map((value) => ({ value, label: u.incidenceOptions[value] }));
  const payId = daily ? `${id}-wage` : `${id}-salary`;
  const inputs = [
    `${id}-reason`,
    `${id}-start`,
    `${id}-end`,
    `${id}-kind`,
    payId,
    ...(daily ? [`${id}-week`] : []),
    `${id}-variable`,
    ...(dismissal ? [`${id}-special`, `${id}-incidences`] : []),
    `${id}-pending`,
    `${id}-children`,
    ...(daily ? [`${id}-month`, `${id}-half`, `${id}-year`] : []),
  ];

  return (
    <>
      <div className="grid content-start gap-6">
        {picker}
        <Choice
          id={`${id}-reason`}
          label={t.reason}
          value={form.reason}
          options={reasonItems}
          hint={u.reasonHints[form.reason]}
          onChange={(reason) => set({ reason })}
        />
        <Dates
          id={id}
          t={t}
          start={form.start}
          end={endText}
          firstDay={uruguay.firstDay}
          wrong={{ start: reversed, end: reversed || early }}
          onStart={(value) => set({ start: value })}
          onEnd={(value) => set({ end: value })}
        />
        {pending && (
          <Check
            id={`${id}-paid`}
            label={u.aguinaldoPaid[pending.half]}
            hint={u.aguinaldoPaidHint}
            checked={form.aguinaldoPaid}
            onChange={(aguinaldoPaid) => set({ aguinaldoPaid })}
          />
        )}
        <Choice id={`${id}-kind`} label={u.payKind} value={form.payKind} options={kindItems} onChange={(payKind) => set({ payKind })} />
        {daily ? (
          <AmountField id={payId} label={u.wage} value={form.wage} invalid={pay.invalid} problemId={problemId} onChange={(value) => set({ wage: value })} />
        ) : (
          <AmountField id={payId} label={u.salary} value={form.salary} invalid={pay.invalid} problemId={problemId} onChange={(value) => set({ salary: value })} />
        )}
        {daily && (
          <AmountField
            id={`${id}-week`}
            label={u.daysPerWeek}
            value={form.daysPerWeek}
            invalid={week.invalid || weekOut}
            problemId={problemId}
            onChange={(value) => set({ daysPerWeek: value })}
          />
        )}
        <AmountField
          id={`${id}-variable`}
          label={u.variable}
          hint={u.variableHints[form.payKind](rules.dismissalAverageMonths)}
          value={form.variable}
          invalid={variable.invalid}
          problemId={problemId}
          onChange={(value) => set({ variable: value })}
        />
        {dismissal && (
          <Check
            id={`${id}-domestic`}
            label={u.domestic}
            hint={u.domesticHint(rules.domesticMinDays)}
            checked={form.domestic}
            onChange={(domestic) => set({ domestic })}
          />
        )}
        {dismissal && (
          <Choice
            id={`${id}-special`}
            label={u.special}
            value={form.special}
            options={specialItems}
            hint={specialHint(u, form.special)}
            onChange={(special) => set({ special })}
          />
        )}
        {dismissal && (
          <Choice
            id={`${id}-incidences`}
            label={u.incidences}
            value={form.incidences}
            options={incidenceItems}
            hint={u.incidencesHint}
            onChange={(incidences) => set({ incidences })}
          />
        )}
        <AmountField
          id={`${id}-pending`}
          label={u.pendingDays}
          hint={u.pendingHint}
          value={form.pendingDays}
          invalid={pendingDays.invalid}
          problemId={problemId}
          onChange={(value) => set({ pendingDays: value })}
        />
        <AmountField
          id={`${id}-children`}
          label={u.children}
          hint={u.childrenHint}
          whole
          value={form.children}
          invalid={children.invalid}
          problemId={problemId}
          onChange={(value) => set({ children: value })}
        />
        <Check id={`${id}-spouse`} label={u.spouse} hint={u.spouseHint} checked={form.spouse} onChange={(spouse) => set({ spouse })} />
        {daily && (
          <details className="group border-t pt-4">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-foreground/90 select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
              <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-90" />
              {u.counted}
            </summary>
            <div className="mt-4 grid gap-6">
              <Hint id={`${id}-counted-hint`}>{u.countedHint}</Hint>
              <AmountField
                id={`${id}-month`}
                label={u.monthDays}
                hint={from ? u.countedFrom(format.dayMonthYear(from.month)) : undefined}
                value={form.monthDays}
                invalid={monthDays.invalid}
                problemId={problemId}
                onChange={(value) => set({ monthDays: value })}
              />
              <AmountField
                id={`${id}-half`}
                label={u.halfDays}
                hint={from ? u.countedFrom(format.dayMonthYear(from.half)) : undefined}
                value={form.halfDays}
                invalid={halfDays.invalid}
                problemId={problemId}
                onChange={(value) => set({ halfDays: value })}
              />
              <AmountField
                id={`${id}-year`}
                label={u.yearDays}
                hint={from ? u.countedFrom(format.dayMonthYear(from.year)) : undefined}
                value={form.yearDays}
                invalid={yearDays.invalid}
                problemId={problemId}
                onChange={(value) => set({ yearDays: value })}
              />
            </div>
          </details>
        )}
      </div>
      <Outcome
        id={id}
        t={t}
        total={result?.total ?? null}
        money={format.money}
        inputs={inputs.join(" ")}
        problem={problem}
        link={link}
        rows={shownRows}
        notes={notes}
      />
    </>
  );
}
