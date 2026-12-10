import { useId, useMemo, useState } from "react";
import { NumberField } from "~/components/number-field";
import { Breakdown, ResultCard, readAmount, usePayFormats, useToday } from "~/components/pay-result";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { type Bonus, desahucioShare, dismissalRule, firstCoveredYear, iessRate, noNoticeDays, noticeDays, type Region, regions, reserveFund, trialDays } from "~/lib/ecuador-labor";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Mode, modes } from "../ecuador-bonus-calculator/logic";
import type { Span } from "../settlement-calculator/logic";
import { type Form, formFrom, initial, linkFields, linkValues } from "./link";
import { type Reason, reasons, settle } from "./logic";

export type Texts = {
  start: string;
  end: string;
  missing: string;
  order: string;
  early: (year: number) => string;
  reason: string;
  reasons: Record<Reason, string>;
  reasonHints: Record<Reason, (days: number) => string>;
  salary: string;
  variable: string;
  variableHint: string;
  region: string;
  regions: Record<Region, string>;
  mode: string;
  modes: Record<Mode, string>;
  modeHint: string;
  paid: Record<Bonus, (year: number) => string>;
  unusedDays: string;
  unusedHint: string;
  fundMonths: string;
  fundHint: (rate: string) => string;
  invalid: string;
  result: string;
  salaryDays: (days: number) => string;
  thirteenth: (span: string) => string;
  thirteenthMonth: string;
  fourteenth: (span: string) => string;
  fourteenthMonth: string;
  previous: Record<Bonus, (year: number) => string>;
  vacations: (days: number, span: string) => string;
  unused: (days: number) => string;
  fund: string;
  unpaidFund: (months: number) => string;
  desahucio: (rate: string) => string;
  severance: (months: number) => string;
  noNotice: (days: number) => string;
  total: string;
  years: (count: number) => string;
  months: (count: number) => string;
  days: (count: number) => string;
  service: (span: string) => string;
  payBy: (days: number) => string;
  trial: (days: number) => string;
  pension: (from: number, until: number) => string;
  cause: string;
  gross: (rate: string) => string;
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

const hintDays: Record<Reason, number> = {
  resignation: noticeDays,
  agreement: noticeDays,
  dismissal: noticeDays,
  term: noticeDays,
  cause: trialDays,
  abandonment: noNoticeDays,
};

export default function EcuadorSettlementCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["ecuador-settlement-calculator"].ui;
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
  const salary = readAmount(form.salary, locale);
  const variable = readAmount(form.variable, locale);
  const unusedDays = readAmount(form.unusedDays, locale);
  const fundMonths = readAmount(form.fundMonths, locale);
  const reversed = start !== null && end !== null && end < start;
  const early = end !== null && end < `${firstCoveredYear}-01-01`;
  const invalid = [salary, variable, unusedDays, fundMonths].some((reading) => reading.invalid);
  const result =
    start && end && !reversed && !early && salary.value !== null && !invalid
      ? settle({
          start,
          end,
          salary: salary.value,
          variable: variable.value ?? 0,
          reason: form.reason,
          region: form.region,
          mode: form.mode,
          unusedDays: unusedDays.value ?? 0,
          unpaidFundMonths: fundMonths.value ?? 0,
          paid: form.paid,
        })
      : null;
  const problem = invalid ? t.invalid : reversed ? t.order : early ? t.early(firstCoveredYear) : null;
  const pending = result?.pendingBonus ?? null;
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues(form, endText, pending !== null),
    defaults: linkValues(initial, today, false),
    apply: (found) => setForm(formFrom(found)),
  });
  const reasonItems = reasons.map((value) => ({ value, label: t.reasons[value] }));
  const percent = (value: number) => `${format.number(value)} %`;

  function spanText(span: Span) {
    const years = Math.floor(span.months / 12);
    const months = span.months % 12;
    const pieces = [years ? t.years(years) : "", months ? t.months(months) : "", span.days ? t.days(span.days) : ""].filter(Boolean);
    return pieces.length ? list.format(pieces) : t.days(0);
  }

  const rows = result
    ? [
        ...(result.salary.amount > 0 ? [{ label: t.salaryDays(result.salary.days), value: result.salary.amount }] : []),
        ...(result.thirteenth.amount > 0
          ? [{ label: result.thirteenth.time ? t.thirteenth(spanText(result.thirteenth.time)) : t.thirteenthMonth, value: result.thirteenth.amount }]
          : []),
        ...(result.fourteenth.amount > 0
          ? [{ label: result.fourteenth.time ? t.fourteenth(spanText(result.fourteenth.time)) : t.fourteenthMonth, value: result.fourteenth.amount }]
          : []),
        ...(pending && result.pendingOwed > 0 ? [{ label: t.previous[pending.bonus](pending.year), value: result.pendingOwed }] : []),
        ...(result.vacations.amount > 0 ? [{ label: t.vacations(result.vacations.days, spanText(result.vacations.time)), value: result.vacations.amount }] : []),
        ...(result.unused.amount > 0 ? [{ label: t.unused(result.unused.days), value: result.unused.amount }] : []),
        ...(result.reserveFund.amount > 0 ? [{ label: t.fund, value: result.reserveFund.amount }] : []),
        ...(result.unpaidReserveFund.amount > 0 ? [{ label: t.unpaidFund(result.unpaidReserveFund.months), value: result.unpaidReserveFund.amount }] : []),
        ...(result.desahucio > 0 ? [{ label: t.desahucio(percent(desahucioShare * 100)), value: result.desahucio }] : []),
        ...(result.severance.amount > 0 ? [{ label: t.severance(result.severance.months), value: result.severance.amount }] : []),
        ...(result.noNotice > 0 ? [{ label: t.noNotice(noNoticeDays), value: -result.noNotice }] : []),
        { label: t.total, value: result.total, strong: true },
      ]
    : [];
  const serviceDays = result ? result.service.months * 30 + result.service.days : 0;
  const serviceYears = result ? Math.floor(result.service.months / 12) : 0;
  const notes = result
    ? [
        t.service(spanText(result.service)),
        ...(form.reason === "resignation" ? [t.payBy(noticeDays)] : []),
        ...(form.reason === "dismissal" && serviceDays <= trialDays ? [t.trial(trialDays)] : []),
        ...(form.reason === "dismissal" && serviceYears >= dismissalRule.pensionFromYears && serviceYears < dismissalRule.pensionUntilYears
          ? [t.pension(dismissalRule.pensionFromYears, dismissalRule.pensionUntilYears)]
          : []),
        ...(form.reason === "cause" ? [t.cause] : []),
        t.gross(percent(iessRate)),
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
              aria-invalid={reversed || early || undefined}
              aria-describedby={reversed || early ? `${id}-problem` : undefined}
              className="w-full tabular-nums"
            />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-reason`}>{t.reason}</Label>
          <Select items={reasonItems} value={form.reason} onValueChange={(reason) => reason && set({ reason })}>
            <SelectTrigger id={`${id}-reason`} aria-describedby={`${id}-reason-hint`} className="w-full [contain:inline-size]">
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
          <Hint id={`${id}-reason-hint`}>{t.reasonHints[form.reason](hintDays[form.reason])}</Hint>
        </div>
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
          <span id={`${id}-region`} className="text-sm font-medium">
            {t.region}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-region`}
            value={form.region}
            onValueChange={(region) => set({ region })}
            options={regions.map((value) => ({ value, label: t.regions[value] }))}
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
            options={[...modes].reverse().map((value) => ({ value, label: t.modes[value] }))}
          />
          <p className="text-sm text-pretty text-muted-foreground">{t.modeHint}</p>
        </div>
        {pending && (
          <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
            <Checkbox className="mt-0.5" checked={form.paid} onCheckedChange={(checked) => set({ paid: checked === true })} />
            {t.paid[pending.bonus](pending.year)}
          </Label>
        )}
        <div className="grid gap-2">
          <Label htmlFor={`${id}-unused`}>{t.unusedDays}</Label>
          <NumberField
            id={`${id}-unused`}
            value={form.unusedDays}
            onChange={(value) => set({ unusedDays: value })}
            aria-invalid={unusedDays.invalid || undefined}
            aria-describedby={unusedDays.invalid ? `${id}-problem ${id}-unused-hint` : `${id}-unused-hint`}
            className="w-full text-left"
          />
          <Hint id={`${id}-unused-hint`}>{t.unusedHint}</Hint>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-fund`}>{t.fundMonths}</Label>
          <NumberField
            id={`${id}-fund`}
            value={form.fundMonths}
            onChange={(value) => set({ fundMonths: value })}
            aria-invalid={fundMonths.invalid || undefined}
            aria-describedby={fundMonths.invalid ? `${id}-problem ${id}-fund-hint` : `${id}-fund-hint`}
            className="w-full text-left"
          />
          <Hint id={`${id}-fund-hint`}>{t.fundHint(percent(reserveFund.percent))}</Hint>
        </div>
      </div>
      <ResultCard
        label={t.result}
        value={result?.total ?? null}
        shown={result ? format.money(result.total) : ""}
        inputs={`${id}-start ${id}-end ${id}-reason ${id}-salary ${id}-variable ${id}-unused ${id}-fund`}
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
