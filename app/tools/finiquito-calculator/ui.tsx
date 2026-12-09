import { useId, useMemo, useState } from "react";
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
import { type Exit, exits, firstDay, settle, vacationBonusPercent, yearEndBonusDays } from "./logic";

export type Texts = {
  start: string;
  end: string;
  missing: string;
  order: string;
  early: string;
  exit: string;
  exits: Record<Exit, string>;
  exitHints: Record<Exit, string>;
  monthly: string;
  monthlyHint: string;
  bonusDays: string;
  vacationRate: string;
  benefitsHint: string;
  pendingDays: string;
  unpaidDays: string;
  daysHint: string;
  border: string;
  bonusPaid: (year: string) => string;
  invalid: string;
  result: string;
  daily: string;
  integrated: string;
  unpaid: (days: number) => string;
  bonus: (days: number) => string;
  vacations: (days: string) => string;
  pending: (days: number) => string;
  vacationBonus: (rate: string) => string;
  seniority: string;
  threeMonths: string;
  twentyDays: string;
  total: string;
  years: (count: number) => string;
  days: (count: number) => string;
  service: (span: string) => string;
  capped: (amount: string) => string;
  seniorityLater: string;
  twentyLater: string;
  gross: string;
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

export default function FiniquitoCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["finiquito-calculator"].ui;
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
  const monthly = readAmount(form.monthly, locale);
  const bonusDays = readAmount(form.bonusDays, locale);
  const vacationRate = readAmount(form.vacationRate, locale);
  const pendingDays = readAmount(form.pendingDays, locale);
  const unpaidDays = readAmount(form.unpaidDays, locale);
  const reversed = start !== null && end !== null && end < start;
  const early = end !== null && end < firstDay;
  const invalid = [monthly, bonusDays, vacationRate, pendingDays, unpaidDays].some((reading) => reading.invalid);
  const result =
    start && end && !reversed && !early && monthly.value !== null && !invalid
      ? settle({
          start,
          end,
          monthly: monthly.value,
          exit: form.exit,
          bonusDays: bonusDays.value ?? yearEndBonusDays,
          vacationRate: (vacationRate.value ?? vacationBonusPercent) / 100,
          pendingDays: pendingDays.value ?? 0,
          unpaidDays: unpaidDays.value ?? 0,
          border: form.border,
          bonusPaid: form.bonusPaid,
        })
      : null;
  const problem = invalid ? t.invalid : reversed ? t.order : early ? t.early : null;
  const exitItems = exits.map((value) => ({ value, label: t.exits[value] }));
  const rate = `${format.number(vacationRate.value ?? vacationBonusPercent)} %`;
  const seniorityShown = form.exit !== "resignation" || (result !== null && result.seniority.amount > 0);
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues(form, endText, { border: seniorityShown, bonusPaid: Boolean(result?.bonus.asked) }),
    defaults: linkValues(initial, today, { border: false, bonusPaid: false }),
    apply: (found) => setForm(formFrom(found)),
  });

  function spanText(years: number, days: number) {
    const pieces = [years ? t.years(years) : "", days ? t.days(days) : ""].filter(Boolean);
    return pieces.length ? list.format(pieces) : t.days(0);
  }

  const rows = result
    ? [
        { label: t.daily, value: result.daily },
        ...(result.threeMonths > 0 ? [{ label: t.integrated, value: result.integrated }] : []),
        ...(result.unpaid.amount > 0 ? [{ label: t.unpaid(result.unpaid.days), value: result.unpaid.amount }] : []),
        ...(result.bonus.amount > 0 ? [{ label: t.bonus(result.bonus.days), value: result.bonus.amount }] : []),
        ...(result.vacations.amount > 0 ? [{ label: t.vacations(format.number(result.vacations.days)), value: result.vacations.amount }] : []),
        ...(result.pending.amount > 0 ? [{ label: t.pending(result.pending.days), value: result.pending.amount }] : []),
        ...(result.vacationBonus > 0 ? [{ label: t.vacationBonus(rate), value: result.vacationBonus }] : []),
        ...(result.seniority.amount > 0 ? [{ label: t.seniority, value: result.seniority.amount }] : []),
        ...(result.threeMonths > 0 ? [{ label: t.threeMonths, value: result.threeMonths }] : []),
        ...(result.twentyDays > 0 ? [{ label: t.twentyDays, value: result.twentyDays }] : []),
        { label: t.total, value: result.total, strong: true },
      ]
    : [];
  const notes = result
    ? [
        t.service(spanText(result.service.years, result.service.days)),
        ...(result.seniority.amount > 0 && result.seniority.capped ? [t.capped(format.money(result.seniority.base))] : []),
        ...(form.exit === "resignation" && result.seniority.amount === 0 ? [t.seniorityLater] : []),
        ...(form.exit === "unjustified" ? [t.twentyLater] : []),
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
              min={start && start > firstDay ? start : firstDay}
              value={endText}
              onChange={(event) => set({ end: event.target.value, bonusPaid: false })}
              aria-invalid={reversed || early || undefined}
              aria-describedby={reversed || early ? `${id}-problem` : undefined}
              className="w-full tabular-nums"
            />
          </div>
        </div>
        {result?.bonus.asked && (
          <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
            <Checkbox className="mt-0.5" checked={form.bonusPaid} onCheckedChange={(checked) => set({ bonusPaid: checked === true })} />
            {t.bonusPaid(endText.slice(0, 4))}
          </Label>
        )}
        <div className="grid gap-2">
          <Label htmlFor={`${id}-exit`}>{t.exit}</Label>
          <Select items={exitItems} value={form.exit} onValueChange={(exit) => exit && set({ exit })}>
            <SelectTrigger id={`${id}-exit`} aria-describedby={`${id}-exit-hint`} className="w-full [contain:inline-size]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {exitItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Hint id={`${id}-exit-hint`}>{t.exitHints[form.exit]}</Hint>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-monthly`}>{t.monthly}</Label>
          <NumberField
            id={`${id}-monthly`}
            value={form.monthly}
            onChange={(value) => set({ monthly: value })}
            aria-invalid={monthly.invalid || undefined}
            aria-describedby={monthly.invalid ? `${id}-problem ${id}-monthly-hint` : `${id}-monthly-hint`}
            className="w-full text-left"
          />
          <Hint id={`${id}-monthly-hint`}>{t.monthlyHint}</Hint>
        </div>
        <div className="grid gap-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="grid content-end gap-2">
              <Label htmlFor={`${id}-bonus-days`}>{t.bonusDays}</Label>
              <NumberField
                id={`${id}-bonus-days`}
                value={form.bonusDays}
                onChange={(value) => set({ bonusDays: value })}
                aria-invalid={bonusDays.invalid || undefined}
                aria-describedby={bonusDays.invalid ? `${id}-problem ${id}-benefits-hint` : `${id}-benefits-hint`}
                className="w-full text-left"
              />
            </div>
            <div className="grid content-end gap-2">
              <Label htmlFor={`${id}-rate`}>{t.vacationRate}</Label>
              <NumberField
                id={`${id}-rate`}
                value={form.vacationRate}
                onChange={(value) => set({ vacationRate: value })}
                aria-invalid={vacationRate.invalid || undefined}
                aria-describedby={vacationRate.invalid ? `${id}-problem ${id}-benefits-hint` : `${id}-benefits-hint`}
                className="w-full text-left"
              />
            </div>
          </div>
          <Hint id={`${id}-benefits-hint`}>{t.benefitsHint}</Hint>
        </div>
        <div className="grid gap-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="grid content-end gap-2">
              <Label htmlFor={`${id}-pending`}>{t.pendingDays}</Label>
              <NumberField
                id={`${id}-pending`}
                value={form.pendingDays}
                onChange={(value) => set({ pendingDays: value })}
                aria-invalid={pendingDays.invalid || undefined}
                aria-describedby={pendingDays.invalid ? `${id}-problem ${id}-days-hint` : `${id}-days-hint`}
                className="w-full text-left"
              />
            </div>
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
          </div>
          <Hint id={`${id}-days-hint`}>{t.daysHint}</Hint>
        </div>
        {seniorityShown && (
          <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
            <Checkbox className="mt-0.5" checked={form.border} onCheckedChange={(checked) => set({ border: checked === true })} />
            {t.border}
          </Label>
        )}
      </div>
      <ResultCard
        label={t.result}
        value={result?.total ?? null}
        shown={result ? format.money(result.total) : ""}
        inputs={`${id}-start ${id}-end ${id}-exit ${id}-monthly ${id}-bonus-days ${id}-rate ${id}-pending ${id}-unpaid`}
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
