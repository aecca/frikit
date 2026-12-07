import { useId, useMemo, useState } from "react";
import { NumberField } from "~/components/number-field";
import { Breakdown, ResultCard, readAmount, usePayFormats, useToday } from "~/components/pay-result";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { familyAllowanceOn, type Health, healthBonus, type Regime, regimes } from "~/lib/peru-labor";
import type { Deposit } from "../cts-calculator/logic";
import { type Pending, type Reason, reasons, type Span, settle } from "./logic";

export type Texts = {
  start: string;
  end: string;
  missing: string;
  order: string;
  reason: string;
  reasons: Record<Reason, string>;
  reasonHint: string;
  contractEnd: string;
  contractEndHint: string;
  health: string;
  healths: Record<Health, string>;
  pendingDays: string;
  expiredDays: string;
  vacationsHint: string;
  paid: Record<Pending, string>;
  result: string;
  computable: string;
  sixth: string;
  cts: (span: string) => string;
  previousCts: Record<Deposit, string>;
  gratification: (months: number) => string;
  july: string;
  bonus: (rate: string) => string;
  vacations: (span: string) => string;
  pending: (days: number) => string;
  expired: (days: number) => string;
  severance: string;
  total: string;
  years: (count: number) => string;
  months: (count: number) => string;
  days: (count: number) => string;
  service: (span: string) => string;
  payBy: string;
  micro: string;
  probation: string;
  short: string;
};

type Form = {
  start: string;
  end: string | null;
  reason: Reason;
  contractEnd: string;
  salary: string;
  family: boolean;
  variable: string;
  regime: Regime;
  health: Health;
  pendingDays: string;
  expiredDays: string;
  paid: boolean;
};

const initial: Form = {
  start: "",
  end: null,
  reason: "resignation",
  contractEnd: "",
  salary: "2000",
  family: false,
  variable: "",
  regime: "general",
  health: "essalud",
  pendingDays: "",
  expiredDays: "",
  paid: false,
};

const healths: Health[] = ["essalud", "eps"];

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

export default function SettlementCalculator({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const t = messages.tools["settlement-calculator"].ui;
  const pay = messages.components.peruPay;
  const id = useId();
  const locale = useNumberLocale(lang);
  const format = usePayFormats(lang, locale, "S/ ");
  const today = useToday();
  const list = useMemo(() => new Intl.ListFormat(lang, { type: "conjunction" }), [lang]);
  const [form, setForm] = useState<Form>(initial);
  const set = (change: Partial<Form>) => setForm((current) => ({ ...current, ...change }));

  const endText = form.end ?? today;
  const start = dateOrNull(form.start);
  const end = dateOrNull(endText);
  const salary = readAmount(form.salary, locale);
  const variable = readAmount(form.variable, locale);
  const pendingDays = readAmount(form.pendingDays, locale);
  const expiredDays = readAmount(form.expiredDays, locale);
  const fixedTerm = form.reason === "dismissal" && form.regime === "general";
  const reversed = start !== null && end !== null && end < start;
  const invalid = salary.invalid || variable.invalid || pendingDays.invalid || expiredDays.invalid;
  const result =
    start && end && !reversed && salary.value !== null
      ? settle({
          start,
          end,
          salary: salary.value,
          family: form.family,
          variable: variable.value ?? 0,
          regime: form.regime,
          health: form.health,
          reason: form.reason,
          contractEnd: fixedTerm ? dateOrNull(form.contractEnd) : null,
          pendingDays: pendingDays.value ?? 0,
          expiredDays: expiredDays.value ?? 0,
          paid: form.paid,
        })
      : null;
  const problem = invalid ? pay.invalid : reversed ? t.order : null;
  const reasonItems = reasons.map((value) => ({ value, label: t.reasons[value] }));
  const regimeItems = regimes.map((value) => ({ value, label: pay.regimes[value] }));
  const rate = `${format.number(healthBonus[form.health] * 100)} %`;

  function spanText(span: Span) {
    const years = Math.floor(span.months / 12);
    const months = span.months % 12;
    const pieces = [years ? t.years(years) : "", months ? t.months(months) : "", span.days ? t.days(span.days) : ""].filter(Boolean);
    return pieces.length ? list.format(pieces) : t.days(0);
  }

  const rows = result
    ? [
        { label: t.computable, value: result.computable },
        ...(result.cts.sixth > 0 && result.cts.amount > 0 ? [{ label: t.sixth, value: result.cts.sixth }] : []),
        ...(result.previousCts ? [{ label: t.previousCts[result.previousCts.period.deposit], value: result.previousCts.amount }] : []),
        ...(result.cts.amount > 0 ? [{ label: t.cts(spanText(result.cts.time)), value: result.cts.amount }] : []),
        ...(result.july
          ? [
              { label: t.july, value: result.july.amount },
              { label: t.bonus(rate), value: result.july.bonus },
            ]
          : []),
        ...(result.gratification.amount > 0
          ? [
              { label: t.gratification(result.gratification.months), value: result.gratification.amount },
              { label: t.bonus(rate), value: result.gratification.bonus },
            ]
          : []),
        ...(result.vacations.amount > 0 ? [{ label: t.vacations(spanText(result.vacations.time)), value: result.vacations.amount }] : []),
        ...(result.pending.amount > 0 ? [{ label: t.pending(result.pending.days), value: result.pending.amount }] : []),
        ...(result.expired.amount > 0 ? [{ label: t.expired(result.expired.days), value: result.expired.amount }] : []),
        ...(result.severance > 0 ? [{ label: t.severance, value: result.severance }] : []),
        { label: t.total, value: result.total, strong: true },
      ]
    : [];
  const notes = result
    ? [
        t.service(spanText(result.service)),
        ...(!result.eligible ? [t.short] : []),
        ...(form.regime === "micro" && result.eligible ? [t.micro] : []),
        ...(form.reason === "dismissal" && result.probation && result.eligible ? [t.probation] : []),
        t.payBy,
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
              onChange={(event) => set({ end: event.target.value, paid: false })}
              aria-invalid={reversed || undefined}
              aria-describedby={reversed ? `${id}-problem` : undefined}
              className="w-full tabular-nums"
            />
          </div>
        </div>
        {result?.pendingKind && (
          <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
            <Checkbox className="mt-0.5" checked={form.paid} onCheckedChange={(checked) => set({ paid: checked === true })} />
            {t.paid[result.pendingKind]}
          </Label>
        )}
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
          <Hint id={`${id}-reason-hint`}>{t.reasonHint}</Hint>
        </div>
        {fixedTerm && (
          <div className="grid gap-2">
            <Label htmlFor={`${id}-contract-end`}>{t.contractEnd}</Label>
            <Input
              id={`${id}-contract-end`}
              type="date"
              min={end ?? undefined}
              value={form.contractEnd}
              onChange={(event) => set({ contractEnd: event.target.value })}
              aria-describedby={`${id}-contract-end-hint`}
              className="w-full tabular-nums sm:w-48"
            />
            <Hint id={`${id}-contract-end-hint`}>{t.contractEndHint}</Hint>
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor={`${id}-salary`}>{pay.salary}</Label>
          <NumberField
            id={`${id}-salary`}
            value={form.salary}
            onChange={(value) => set({ salary: value })}
            aria-invalid={salary.invalid || undefined}
            aria-describedby={salary.invalid ? `${id}-problem` : undefined}
            className="w-full text-left"
          />
        </div>
        <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
          <Checkbox className="mt-0.5" checked={form.family} onCheckedChange={(checked) => set({ family: checked === true })} />
          {pay.family(format.plain(familyAllowanceOn(end ?? today)))}
        </Label>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-variable`}>{pay.variable}</Label>
          <NumberField
            id={`${id}-variable`}
            value={form.variable}
            onChange={(value) => set({ variable: value })}
            aria-invalid={variable.invalid || undefined}
            aria-describedby={variable.invalid ? `${id}-problem ${id}-variable-hint` : `${id}-variable-hint`}
            className="w-full text-left"
          />
          <Hint id={`${id}-variable-hint`}>{pay.variableHint}</Hint>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-regime`}>{pay.regime}</Label>
          <Select items={regimeItems} value={form.regime} onValueChange={(regime) => regime && set({ regime })}>
            <SelectTrigger id={`${id}-regime`} aria-describedby={`${id}-regime-hint`} className="w-full [contain:inline-size]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {regimeItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Hint id={`${id}-regime-hint`}>{pay.regimeHint}</Hint>
        </div>
        {form.regime !== "micro" && (
          <div className="grid gap-2">
            <span id={`${id}-health`} className="text-sm font-medium">
              {t.health}
            </span>
            <SegmentedControl
              aria-labelledby={`${id}-health`}
              value={form.health}
              onValueChange={(health) => set({ health })}
              options={healths.map((value) => ({ value, label: t.healths[value] }))}
            />
          </div>
        )}
        <div className="grid gap-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="grid content-end gap-2">
              <Label htmlFor={`${id}-pending`}>{t.pendingDays}</Label>
              <NumberField
                id={`${id}-pending`}
                value={form.pendingDays}
                onChange={(value) => set({ pendingDays: value })}
                aria-invalid={pendingDays.invalid || undefined}
                aria-describedby={pendingDays.invalid ? `${id}-problem ${id}-vacations-hint` : `${id}-vacations-hint`}
                className="w-full text-left"
              />
            </div>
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
          </div>
          <Hint id={`${id}-vacations-hint`}>{t.vacationsHint}</Hint>
        </div>
      </div>
      <ResultCard
        label={t.result}
        value={result?.total ?? null}
        shown={result ? format.money(result.total) : ""}
        inputs={`${id}-start ${id}-end ${id}-reason ${id}-salary ${id}-variable ${id}-regime ${id}-pending ${id}-expired`}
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
