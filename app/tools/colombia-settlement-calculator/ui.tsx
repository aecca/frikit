import { useId, useMemo, useState } from "react";
import { NumberField } from "~/components/number-field";
import { Breakdown, ResultCard, readAmount, usePayFormats, useToday } from "~/components/pay-result";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Form, formFrom, initial, linkFields, linkValues } from "./link";
import { type Contract, contracts, firstDay, interestRate, premiumWindow, settle, withinProbation } from "./logic";

export type Texts = {
  start: string;
  end: string;
  missing: string;
  order: string;
  early: (year: string) => string;
  salary: string;
  salaryHint: string;
  dismissed: string;
  dismissedHint: string;
  contract: string;
  contracts: Record<Contract, string>;
  agreedEnd: string;
  unpaidDays: string;
  vacationTaken: string;
  daysHint: string;
  premiumPaid: (month: string) => string;
  invalid: string;
  result: string;
  severance: (days: number) => string;
  interest: (rate: string) => string;
  premium: (days: number) => string;
  vacations: (days: string) => string;
  unpaid: (days: number) => string;
  unpaidAllowance: string;
  dismissal: (days: string) => string;
  total: string;
  years: (count: number) => string;
  months: (count: number) => string;
  days: (count: number) => string;
  service: (span: string) => string;
  allowance: (amount: string) => string;
  premiumDone: string;
  agreedMissing: string;
  previousYear: (year: string) => string;
  probation: string;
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

export default function ColombiaSettlementCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["colombia-settlement-calculator"].ui;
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
  const agreedEnd = dateOrNull(form.agreedEnd);
  const salary = readAmount(form.salary, locale);
  const unpaidDays = readAmount(form.unpaidDays, locale);
  const vacationTaken = readAmount(form.vacationTaken, locale);
  const reversed = start !== null && end !== null && end < start;
  const early = end !== null && end < firstDay;
  const invalid = [salary, unpaidDays, vacationTaken].some((reading) => reading.invalid);
  const fixed = form.dismissed && form.contract === "fixed";
  const timing = end ? premiumWindow(end) : null;
  const result =
    start && end && !reversed && !early && salary.value !== null && !invalid
      ? settle({
          start,
          end,
          salary: salary.value,
          dismissed: form.dismissed,
          contract: form.contract,
          agreedEnd,
          unpaidDays: unpaidDays.value ?? 0,
          vacationTaken: vacationTaken.value ?? 0,
          premiumPaid: form.premiumPaid,
        })
      : null;
  const problem = invalid ? t.invalid : reversed ? t.order : early ? t.early(firstDay.slice(0, 4)) : null;
  const contractItems = contracts.map((value) => ({ value, label: t.contracts[value] }));
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues(form, endText, { premiumPaid: Boolean(timing?.asked) }),
    defaults: linkValues(initial, today, { premiumPaid: false }),
    apply: (found) => setForm(formFrom(found)),
  });

  function spanText(service: number) {
    const years = Math.floor(service / 360);
    const months = Math.floor((service % 360) / 30);
    const days = service % 30;
    const pieces = [years ? t.years(years) : "", months ? t.months(months) : "", days ? t.days(days) : ""].filter(Boolean);
    return pieces.length ? list.format(pieces) : t.days(0);
  }

  const rows = result
    ? [
        ...(result.severance.amount > 0 ? [{ label: t.severance(result.severance.days), value: result.severance.amount }] : []),
        ...(result.interest > 0 ? [{ label: t.interest(`${format.number(interestRate)} %`), value: result.interest }] : []),
        ...(result.premium.amount > 0 ? [{ label: t.premium(result.premium.days), value: result.premium.amount }] : []),
        ...(result.vacations.amount > 0 ? [{ label: t.vacations(format.number(result.vacations.days)), value: result.vacations.amount }] : []),
        ...(result.unpaid.amount > 0 ? [{ label: t.unpaid(result.unpaid.days), value: result.unpaid.amount }] : []),
        ...(result.unpaid.allowance > 0 ? [{ label: t.unpaidAllowance, value: result.unpaid.allowance }] : []),
        ...(result.dismissal.amount > 0 ? [{ label: t.dismissal(format.number(result.dismissal.days)), value: result.dismissal.amount }] : []),
        { label: t.total, value: result.total, strong: true },
      ]
    : [];
  const notes = result
    ? [
        t.service(spanText(result.service)),
        ...(result.allowance > 0 ? [t.allowance(format.plain(result.allowance))] : []),
        ...(result.premium.paid ? [t.premiumDone] : []),
        ...(fixed && agreedEnd === null ? [t.agreedMissing] : []),
        ...(result.previousYear && end ? [t.previousYear(String(Number(end.slice(0, 4)) - 1))] : []),
        ...(form.dismissed && withinProbation(result.service) ? [t.probation] : []),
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
              onChange={(event) => set({ end: event.target.value, premiumPaid: false })}
              aria-invalid={reversed || early || undefined}
              aria-describedby={reversed || early ? `${id}-problem` : undefined}
              className="w-full tabular-nums"
            />
          </div>
        </div>
        {timing?.asked && (
          <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
            <Checkbox className="mt-0.5" checked={form.premiumPaid} onCheckedChange={(checked) => set({ premiumPaid: checked === true })} />
            {t.premiumPaid(format.monthYear(timing.payBy))}
          </Label>
        )}
        <div className="grid gap-2">
          <Label htmlFor={`${id}-salary`}>{t.salary}</Label>
          <NumberField
            id={`${id}-salary`}
            value={form.salary}
            onChange={(value) => set({ salary: value })}
            aria-invalid={salary.invalid || undefined}
            aria-describedby={salary.invalid ? `${id}-problem ${id}-salary-hint` : `${id}-salary-hint`}
            className="w-full text-left"
          />
          <Hint id={`${id}-salary-hint`}>{t.salaryHint}</Hint>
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
              <Label htmlFor={`${id}-vacation`}>{t.vacationTaken}</Label>
              <NumberField
                id={`${id}-vacation`}
                value={form.vacationTaken}
                onChange={(value) => set({ vacationTaken: value })}
                aria-invalid={vacationTaken.invalid || undefined}
                aria-describedby={vacationTaken.invalid ? `${id}-problem ${id}-days-hint` : `${id}-days-hint`}
                className="w-full text-left"
              />
            </div>
          </div>
          <Hint id={`${id}-days-hint`}>{t.daysHint}</Hint>
        </div>
        <div className="grid gap-2">
          <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
            <Checkbox
              className="mt-0.5"
              checked={form.dismissed}
              onCheckedChange={(checked) => set({ dismissed: checked === true })}
              aria-describedby={`${id}-dismissed-hint`}
            />
            {t.dismissed}
          </Label>
          <Hint id={`${id}-dismissed-hint`}>{t.dismissedHint}</Hint>
        </div>
        {form.dismissed && (
          <div className="grid gap-2">
            <span id={`${id}-contract`} className="text-sm font-medium">
              {t.contract}
            </span>
            <SegmentedControl aria-labelledby={`${id}-contract`} value={form.contract} onValueChange={(contract) => set({ contract })} options={contractItems} />
          </div>
        )}
        {fixed && (
          <div className="grid gap-2">
            <Label htmlFor={`${id}-agreed`}>{t.agreedEnd}</Label>
            <Input
              id={`${id}-agreed`}
              type="date"
              min={end ?? undefined}
              value={form.agreedEnd}
              onChange={(event) => set({ agreedEnd: event.target.value })}
              className="w-full tabular-nums"
            />
          </div>
        )}
      </div>
      <ResultCard
        label={t.result}
        value={result?.total ?? null}
        shown={result ? format.plain(result.total) : ""}
        inputs={`${id}-start ${id}-end ${id}-salary ${id}-unpaid ${id}-vacation`}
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
