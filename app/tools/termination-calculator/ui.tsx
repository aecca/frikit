import { useId, useMemo, useState } from "react";
import { NumberField } from "~/components/number-field";
import { Breakdown, ResultCard, readAmount, usePayFormats, useToday } from "~/components/pay-result";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import type { Span } from "../settlement-calculator/logic";
import { type Notice, notices, type Reason, reasons, settle } from "./logic";

export type Texts = {
  start: string;
  end: string;
  endHint: string;
  missing: string;
  order: string;
  reason: string;
  reasons: Record<Reason, string>;
  notice: string;
  notices: Record<Notice, string>;
  resignationNotices: Record<Notice, string>;
  salary: string;
  variable: string;
  variableHint: string;
  fgts: string;
  fgtsHint: string;
  expiredDays: string;
  doubleDays: string;
  vacationsHint: string;
  invalid: string;
  result: string;
  balance: (days: number) => string;
  noticePay: (days: string) => string;
  thirteenth: (year: number, months: number) => string;
  vacations: (months: number) => string;
  expired: (days: number, double: number) => string;
  fine: (rate: string) => string;
  discount: string;
  total: string;
  years: (count: number) => string;
  months: (count: number) => string;
  days: (count: number) => string;
  service: (span: string) => string;
  projected: (date: string) => string;
  advance: string;
  fineMissing: (rate: string) => string;
  fineAccount: string;
  cause: string;
  payBy: string;
  gross: string;
};

type Form = {
  start: string;
  end: string | null;
  reason: Reason;
  notice: Notice;
  salary: string;
  variable: string;
  fgts: string;
  expiredDays: string;
  doubleDays: string;
};

const initial: Form = {
  start: "",
  end: null,
  reason: "dismissal",
  notice: "paid",
  salary: "3000",
  variable: "",
  fgts: "",
  expiredDays: "",
  doubleDays: "",
};

const noticeReasons: readonly Reason[] = ["dismissal", "agreement", "resignation"];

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

export default function TerminationCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["termination-calculator"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const format = usePayFormats(lang, locale, "R$ ");
  const today = useToday();
  const list = useMemo(() => new Intl.ListFormat(lang, { type: "conjunction" }), [lang]);
  const [form, setForm] = useState<Form>(initial);
  const set = (change: Partial<Form>) => setForm((current) => ({ ...current, ...change }));

  const endText = form.end ?? today;
  const start = dateOrNull(form.start);
  const end = dateOrNull(endText);
  const salary = readAmount(form.salary, locale);
  const variable = readAmount(form.variable, locale);
  const fgts = readAmount(form.fgts, locale);
  const expiredDays = readAmount(form.expiredDays, locale);
  const doubleDays = readAmount(form.doubleDays, locale);
  const reversed = start !== null && end !== null && end < start;
  const invalid = [salary, variable, fgts, expiredDays, doubleDays].some((reading) => reading.invalid);
  const withNotice = noticeReasons.includes(form.reason);
  const withFine = form.reason === "dismissal" || form.reason === "agreement";
  const result =
    start && end && !reversed && salary.value !== null && !invalid
      ? settle({
          start,
          end,
          salary: salary.value,
          variable: variable.value ?? 0,
          reason: form.reason,
          notice: form.notice,
          fgts: withFine ? fgts.value : null,
          expiredDays: expiredDays.value ?? 0,
          doubleDays: doubleDays.value ?? 0,
        })
      : null;
  const problem = invalid ? t.invalid : reversed ? t.order : null;
  const reasonItems = reasons.map((value) => ({ value, label: t.reasons[value] }));
  const noticeLabels = form.reason === "resignation" ? t.resignationNotices : t.notices;
  const rate = result ? `${format.number(result.fine.rate * 100)} %` : "";

  function spanText(span: Span) {
    const years = Math.floor(span.months / 12);
    const months = span.months % 12;
    const pieces = [years ? t.years(years) : "", months ? t.months(months) : "", span.days ? t.days(span.days) : ""].filter(Boolean);
    return pieces.length ? list.format(pieces) : t.days(0);
  }

  const rows = result
    ? [
        ...(result.balance.amount > 0 ? [{ label: t.balance(result.balance.days), value: result.balance.amount }] : []),
        ...(result.notice.amount > 0 ? [{ label: t.noticePay(format.number(result.notice.days)), value: result.notice.amount }] : []),
        ...result.thirteenth.map((entry) => ({ label: t.thirteenth(entry.year, entry.months), value: entry.amount })),
        ...(result.vacations.amount > 0 ? [{ label: t.vacations(result.vacations.months), value: result.vacations.amount }] : []),
        ...(result.expired.amount > 0 ? [{ label: t.expired(result.expired.days, result.expired.double), value: result.expired.amount }] : []),
        ...(result.fine.amount > 0 ? [{ label: t.fine(rate), value: result.fine.amount }] : []),
        ...(result.discount > 0 ? [{ label: t.discount, value: -result.discount }] : []),
        { label: t.total, value: result.total, strong: true },
      ]
    : [];
  const notes = result
    ? [
        t.service(spanText(result.service)),
        ...(result.projected !== end ? [t.projected(format.dayMonthYear(result.projected))] : []),
        ...(result.thirteenth.some((entry) => entry.year === Number(endText.slice(0, 4))) ? [t.advance] : []),
        ...(result.fine.missing ? [t.fineMissing(rate)] : []),
        ...(result.fine.amount > 0 ? [t.fineAccount] : []),
        ...(form.reason === "cause" ? [t.cause] : []),
        t.payBy,
        t.gross,
      ]
    : [];

  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-12">
      <div className="grid content-start gap-6">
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
              aria-describedby={reversed ? `${id}-problem` : undefined}
              className="w-full tabular-nums"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-end`}>{t.end}</Label>
            <Input
              id={`${id}-end`}
              type="date"
              min={start ?? undefined}
              value={endText}
              onChange={(event) => set({ end: event.target.value })}
              aria-invalid={reversed || undefined}
              aria-describedby={reversed ? `${id}-problem ${id}-end-hint` : `${id}-end-hint`}
              className="w-full tabular-nums"
            />
          </div>
          <div className="sm:col-span-2 md:col-span-1 lg:col-span-2">
            <Hint id={`${id}-end-hint`}>{t.endHint}</Hint>
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-reason`}>{t.reason}</Label>
          <Select items={reasonItems} value={form.reason} onValueChange={(reason) => reason && set({ reason, notice: reason === "resignation" ? "worked" : "paid" })}>
            <SelectTrigger id={`${id}-reason`} className="w-full [contain:inline-size]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {reasonItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {withNotice && (
          <div className="grid gap-2">
            <span id={`${id}-notice`} className="text-sm font-medium">
              {t.notice}
            </span>
            <SegmentedControl
              aria-labelledby={`${id}-notice`}
              value={form.notice}
              onValueChange={(notice) => set({ notice })}
              options={(form.reason === "resignation" ? [...notices].reverse() : notices).map((value) => ({ value, label: noticeLabels[value] }))}
            />
          </div>
        )}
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
        {withFine && (
          <div className="grid gap-2">
            <Label htmlFor={`${id}-fgts`}>{t.fgts}</Label>
            <NumberField
              id={`${id}-fgts`}
              value={form.fgts}
              onChange={(value) => set({ fgts: value })}
              aria-invalid={fgts.invalid || undefined}
              aria-describedby={fgts.invalid ? `${id}-problem ${id}-fgts-hint` : `${id}-fgts-hint`}
              className="w-full text-left"
            />
            <Hint id={`${id}-fgts-hint`}>{t.fgtsHint}</Hint>
          </div>
        )}
        <div className="grid gap-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="grid content-end gap-2">
              <Label htmlFor={`${id}-expired`}>{t.expiredDays}</Label>
              <NumberField
                id={`${id}-expired`}
                value={form.expiredDays}
                onChange={(value) => set({ expiredDays: value })}
                aria-invalid={expiredDays.invalid || undefined}
                aria-describedby={expiredDays.invalid ? `${id}-problem ${id}-vacations-hint` : `${id}-vacations-hint`}
                className="w-full text-left"
              />
            </div>
            <div className="grid content-end gap-2">
              <Label htmlFor={`${id}-double`}>{t.doubleDays}</Label>
              <NumberField
                id={`${id}-double`}
                value={form.doubleDays}
                onChange={(value) => set({ doubleDays: value })}
                aria-invalid={doubleDays.invalid || undefined}
                aria-describedby={doubleDays.invalid ? `${id}-problem ${id}-vacations-hint` : `${id}-vacations-hint`}
                className="w-full text-left"
              />
            </div>
          </div>
          <Hint id={`${id}-vacations-hint`}>{t.vacationsHint}</Hint>
        </div>
      </div>
      <ResultCard
        label={t.result}
        value={result?.total ?? null}
        shown={result ? format.money(result.total) : ""}
        inputs={`${id}-start ${id}-end ${id}-reason ${id}-salary ${id}-variable ${id}-fgts ${id}-expired ${id}-double`}
        problem={problem}
        problemId={`${id}-problem`}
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
