import { type ReactNode, useId, useMemo, useState } from "react";
import { ExternalLink } from "~/components/external-link";
import { NumberField } from "~/components/number-field";
import { Breakdown, ResultCard, readAmount, usePayFormats, useToday } from "~/components/pay-result";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Form, formFrom, initial, linkFields, linkValues } from "./link";
import { type Cause, capUf, causes, minYears, noticeDays, settle, surchargeRate, ufOn, ufSource, yearlyVacation } from "./logic";

export type Texts = {
  start: string;
  end: string;
  missing: string;
  order: string;
  cause: string;
  causes: Record<Cause, string>;
  causeHints: Record<Cause, string>;
  unjustified: string;
  surchargeHint: (rate: string) => string;
  implausible: string;
  noticeGiven: (days: number) => string;
  salary: string;
  extras: string;
  payHint: string;
  unpaidDays: string;
  vacationDays: string;
  daysHint: string;
  southern: string;
  uf: string;
  ufHint: (cap: number) => string;
  ufSource: string;
  invalid: string;
  result: string;
  unpaid: (days: number) => string;
  vacation: (working: string, calendar: string) => string;
  notice: string;
  severance: (years: number) => string;
  surcharge: (rate: string) => string;
  total: string;
  years: (count: number) => string;
  months: (count: number) => string;
  days: (count: number) => string;
  service: (span: string) => string;
  capped: (amount: string) => string;
  short: (years: number) => string;
  work: string;
  yearly: (days: number) => string;
  tax: string;
};

function dateOrNull(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function Hint({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="text-sm text-pretty text-muted-foreground">
      {children}
    </p>
  );
}

export default function ChileFiniquitoCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["chile-finiquito-calculator"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const format = usePayFormats(lang, locale, "$");
  const today = useToday();
  const list = useMemo(() => new Intl.ListFormat(lang, { type: "conjunction" }), [lang]);
  const [form, setForm] = useState<Form>(initial);
  const set = (change: Partial<Form>) => setForm((current) => ({ ...current, ...change }));

  const endText = form.end ?? today;
  const start = dateOrNull(form.start);
  const end = dateOrNull(endText);
  const ufText = form.uf ?? format.typed(ufOn(today));
  const salary = readAmount(form.salary, locale);
  const extras = readAmount(form.extras, locale);
  const unpaidDays = readAmount(form.unpaidDays, locale);
  const vacationDays = readAmount(form.vacationDays, locale);
  const uf = readAmount(ufText, locale);
  const reversed = start !== null && end !== null && end < start;
  const invalid = [salary, extras, unpaidDays, vacationDays, uf].some((reading) => reading.invalid);
  const dismissal = form.cause !== "resignation";
  const result =
    start && end && !reversed && salary.value !== null && !invalid
      ? settle({
          start,
          end,
          salary: salary.value,
          extras: extras.value ?? 0,
          cause: form.cause,
          unjustified: dismissal && form.unjustified,
          implausible: form.cause === "misconduct" && form.implausible,
          noticeGiven: form.cause === "needs" && form.noticeGiven,
          unpaidDays: unpaidDays.value ?? 0,
          vacationDays: vacationDays.value ?? 0,
          southern: form.southern,
          uf: uf.value || ufOn(today),
        })
      : null;
  const problem = invalid ? t.invalid : reversed ? t.order : null;
  const causeItems = causes.map((value) => ({ value, label: t.causes[value] }));
  const rate = (value: number) => `${format.number(value)} %`;
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues(form, endText),
    defaults: linkValues(initial, today),
    apply: (found) => setForm(formFrom(found)),
  });

  function spanText(years: number, months: number, days: number) {
    const pieces = [years ? t.years(years) : "", months ? t.months(months) : "", days ? t.days(days) : ""].filter(Boolean);
    return pieces.length ? list.format(pieces) : t.days(0);
  }

  const rows = result
    ? [
        ...(result.unpaid.amount > 0 ? [{ label: t.unpaid(result.unpaid.days), value: result.unpaid.amount }] : []),
        ...(result.vacation.amount > 0
          ? [{ label: t.vacation(format.number(result.vacation.proportional + result.vacation.pending), format.number(result.vacation.calendar)), value: result.vacation.amount }]
          : []),
        ...(result.notice > 0 ? [{ label: t.notice, value: result.notice }] : []),
        ...(result.severance.amount > 0 ? [{ label: t.severance(result.severance.years), value: result.severance.amount }] : []),
        ...(result.surcharge.amount > 0 ? [{ label: t.surcharge(rate(result.surcharge.rate)), value: result.surcharge.amount }] : []),
        { label: t.total, value: result.total, strong: true },
      ]
    : [];
  const notes = result
    ? [
        t.service(spanText(result.service.years, result.service.months, result.service.days)),
        ...(result.capped ? [t.capped(format.plain(result.cap))] : []),
        ...(result.severance.short ? [t.short(minYears)] : []),
        ...(form.cause === "term" ? [t.work] : []),
        ...(result.vacation.yearly !== yearlyVacation(0, form.southern) ? [t.yearly(result.vacation.yearly)] : []),
        ...(result.notice + result.severance.amount > 0 ? [t.tax] : []),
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
              aria-describedby={reversed ? `${id}-problem` : undefined}
              className="w-full tabular-nums"
            />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-cause`}>{t.cause}</Label>
          <Select items={causeItems} value={form.cause} onValueChange={(cause) => cause && set({ cause })}>
            <SelectTrigger id={`${id}-cause`} aria-describedby={`${id}-cause-hint`} className="w-full [contain:inline-size]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {causeItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Hint id={`${id}-cause-hint`}>{t.causeHints[form.cause]}</Hint>
        </div>
        {form.cause === "needs" && (
          <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
            <Checkbox className="mt-0.5" checked={form.noticeGiven} onCheckedChange={(checked) => set({ noticeGiven: checked === true })} />
            {t.noticeGiven(noticeDays)}
          </Label>
        )}
        {dismissal && (
          <div className="grid gap-2">
            <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
              <Checkbox
                className="mt-0.5"
                checked={form.unjustified}
                onCheckedChange={(checked) => set({ unjustified: checked === true })}
                aria-describedby={`${id}-court-hint`}
              />
              {t.unjustified}
            </Label>
            <Hint id={`${id}-court-hint`}>{t.surchargeHint(rate(surchargeRate(form.cause, form.implausible)))}</Hint>
          </div>
        )}
        {form.cause === "misconduct" && form.unjustified && (
          <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
            <Checkbox className="mt-0.5" checked={form.implausible} onCheckedChange={(checked) => set({ implausible: checked === true })} />
            {t.implausible}
          </Label>
        )}
        <div className="grid gap-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="grid content-end gap-2">
              <Label htmlFor={`${id}-salary`}>{t.salary}</Label>
              <NumberField
                id={`${id}-salary`}
                value={form.salary}
                onChange={(value) => set({ salary: value })}
                aria-invalid={salary.invalid || undefined}
                aria-describedby={salary.invalid ? `${id}-problem ${id}-pay-hint` : `${id}-pay-hint`}
                className="w-full text-left"
              />
            </div>
            <div className="grid content-end gap-2">
              <Label htmlFor={`${id}-extras`}>{t.extras}</Label>
              <NumberField
                id={`${id}-extras`}
                value={form.extras}
                onChange={(value) => set({ extras: value })}
                aria-invalid={extras.invalid || undefined}
                aria-describedby={extras.invalid ? `${id}-problem ${id}-pay-hint` : `${id}-pay-hint`}
                className="w-full text-left"
              />
            </div>
          </div>
          <Hint id={`${id}-pay-hint`}>{t.payHint}</Hint>
        </div>
        <div className="grid gap-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="grid content-end gap-2">
              <Label htmlFor={`${id}-unpaid`}>{t.unpaidDays}</Label>
              <NumberField
                id={`${id}-unpaid`}
                value={form.unpaidDays}
                onChange={(value) => set({ unpaidDays: value })}
                aria-invalid={unpaidDays.invalid || undefined}
                aria-describedby={unpaidDays.invalid ? `${id}-problem ${id}-days-hint` : `${id}-days-hint`}
                className="w-full text-left"
              />
            </div>
            <div className="grid content-end gap-2">
              <Label htmlFor={`${id}-vacation`}>{t.vacationDays}</Label>
              <NumberField
                id={`${id}-vacation`}
                value={form.vacationDays}
                onChange={(value) => set({ vacationDays: value })}
                aria-invalid={vacationDays.invalid || undefined}
                aria-describedby={vacationDays.invalid ? `${id}-problem ${id}-days-hint` : `${id}-days-hint`}
                className="w-full text-left"
              />
            </div>
          </div>
          <Hint id={`${id}-days-hint`}>{t.daysHint}</Hint>
        </div>
        <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
          <Checkbox className="mt-0.5" checked={form.southern} onCheckedChange={(checked) => set({ southern: checked === true })} />
          {t.southern}
        </Label>
        {dismissal && (
          <div className="grid gap-2">
            <Label htmlFor={`${id}-uf`}>{t.uf}</Label>
            <NumberField
              id={`${id}-uf`}
              value={ufText}
              onChange={(value) => set({ uf: value })}
              aria-invalid={uf.invalid || undefined}
              aria-describedby={uf.invalid ? `${id}-problem ${id}-uf-hint` : `${id}-uf-hint`}
              className="w-full text-left"
            />
            <Hint id={`${id}-uf-hint`}>
              {t.ufHint(capUf)} <ExternalLink href={ufSource}>{t.ufSource}</ExternalLink>
            </Hint>
          </div>
        )}
      </div>
      <ResultCard
        label={t.result}
        value={result?.total ?? null}
        shown={result ? format.plain(result.total) : ""}
        inputs={`${id}-start ${id}-end ${id}-cause ${id}-salary ${id}-extras ${id}-unpaid ${id}-vacation${dismissal ? ` ${id}-uf` : ""}`}
        problem={problem}
        problemId={`${id}-problem`}
        link={link}
      >
        {!result && !problem && <p className="border-t pt-5 text-pretty text-muted-foreground">{t.missing}</p>}
        {result && (
          <>
            <Breakdown money={format.plain} rows={rows} />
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
