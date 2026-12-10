import type { ReactNode } from "react";
import { NumberField } from "~/components/number-field";
import { Breakdown, ResultCard, type usePayFormats } from "~/components/pay-result";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";

export type CommonTexts = {
  country: string;
  reason: string;
  start: string;
  end: string;
  missing: string;
  order: string;
  early: (date: string) => string;
  invalid: string;
  result: string;
  total: string;
  years: (count: number) => string;
  months: (count: number) => string;
  days: (count: number) => string;
  service: (span: string) => string;
};

export type Formats = ReturnType<typeof usePayFormats>;

export type Span = { years: number; months: number; days: number };

export type Row = { label: string; value: number };

export function dateOrNull(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

export function spanText(t: CommonTexts, list: Intl.ListFormat, span: Span) {
  const pieces = [span.years ? t.years(span.years) : "", span.months ? t.months(span.months) : "", span.days ? t.days(span.days) : ""].filter(Boolean);
  return pieces.length ? list.format(pieces) : t.days(0);
}

export function Hint({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="text-sm text-pretty text-muted-foreground">
      {children}
    </p>
  );
}

export function AmountField({
  id,
  label,
  value,
  invalid,
  hint,
  whole,
  problemId,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  invalid: boolean;
  hint?: string;
  whole?: boolean;
  problemId: string;
  onChange: (value: string) => void;
}) {
  const described = [invalid ? problemId : "", hint ? `${id}-hint` : ""].filter(Boolean).join(" ");
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <NumberField
        id={id}
        value={value}
        onChange={onChange}
        inputMode={whole ? "numeric" : "decimal"}
        aria-invalid={invalid || undefined}
        aria-describedby={described || undefined}
        className="w-full text-left"
      />
      {hint && <Hint id={`${id}-hint`}>{hint}</Hint>}
    </div>
  );
}

export function Check({
  id,
  label,
  checked,
  hint,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  hint?: string;
  onChange: (checked: boolean) => void;
}) {
  const check = (
    <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
      <Checkbox
        className="mt-0.5"
        checked={checked}
        onCheckedChange={(value) => onChange(value === true)}
        aria-describedby={hint ? `${id}-hint` : undefined}
      />
      {label}
    </Label>
  );
  if (!hint) return check;
  return (
    <div className="grid gap-2">
      {check}
      <Hint id={`${id}-hint`}>{hint}</Hint>
    </div>
  );
}

export function Choice<Option extends string>({
  id,
  label,
  value,
  options,
  hint,
  onChange,
}: {
  id: string;
  label: string;
  value: Option;
  options: { value: Option; label: string }[];
  hint?: string;
  onChange: (value: Option) => void;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select items={options} value={value} onValueChange={(next) => next && onChange(next)}>
        <SelectTrigger id={id} aria-describedby={hint ? `${id}-hint` : undefined} className="w-full [contain:inline-size]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {hint && <Hint id={`${id}-hint`}>{hint}</Hint>}
    </div>
  );
}

export function Dates({
  id,
  t,
  start,
  end,
  firstDay,
  wrong,
  onStart,
  onEnd,
}: {
  id: string;
  t: CommonTexts;
  start: string;
  end: string;
  firstDay: string;
  wrong: { start: boolean; end: boolean };
  onStart: (value: string) => void;
  onEnd: (value: string) => void;
}) {
  const startDay = dateOrNull(start);
  return (
    <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
      <div className="grid gap-2">
        <Label htmlFor={`${id}-start`}>{t.start}</Label>
        <Input
          id={`${id}-start`}
          type="date"
          max={dateOrNull(end) ?? undefined}
          value={start}
          onChange={(event) => onStart(event.target.value)}
          aria-invalid={wrong.start || undefined}
          aria-describedby={wrong.start ? `${id}-problem` : undefined}
          className="w-full tabular-nums"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-end`}>{t.end}</Label>
        <Input
          id={`${id}-end`}
          type="date"
          min={startDay && startDay > firstDay ? startDay : firstDay}
          value={end}
          onChange={(event) => onEnd(event.target.value)}
          aria-invalid={wrong.end || undefined}
          aria-describedby={wrong.end ? `${id}-problem` : undefined}
          className="w-full tabular-nums"
        />
      </div>
    </div>
  );
}

export function Outcome({
  id,
  t,
  total,
  money,
  inputs,
  problem,
  link,
  rows,
  notes,
}: {
  id: string;
  t: CommonTexts;
  total: number | null;
  money: (value: number) => string;
  inputs: string;
  problem: string | null;
  link: string;
  rows: Row[];
  notes: string[];
}) {
  return (
    <ResultCard
      label={t.result}
      value={total}
      shown={total === null ? "" : money(total)}
      inputs={inputs}
      problem={problem}
      problemId={`${id}-problem`}
      link={link}
    >
      {total === null && !problem && <p className="border-t pt-5 text-pretty text-muted-foreground">{t.missing}</p>}
      {total !== null && (
        <>
          <Breakdown money={money} rows={[...rows, { label: t.total, value: total, strong: true }]} />
          <div className="grid gap-2 text-sm text-pretty text-muted-foreground">
            {notes.map((note) => (
              <p key={note}>{note}</p>
            ))}
          </div>
        </>
      )}
    </ResultCard>
  );
}
