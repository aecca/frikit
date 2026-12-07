import { type ReactNode, useMemo } from "react";
import { CopyButton } from "~/components/copy-button";
import { NumberField } from "~/components/number-field";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { builtDay, useBrowserValue } from "~/lib/browser";
import { parseNumber } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Regime, regimes } from "~/lib/peru-labor";

export type Texts = {
  salary: string;
  invalid: string;
  family: (amount: string) => string;
  variable: string;
  variableHint: string;
  start: string;
  startHint: (from: string) => string;
  regime: string;
  regimes: Record<Regime, string>;
  regimeHint: string;
};

export type Pay = { salary: string; family: boolean; variable: string; start: string; regime: Regime };

export const startingPay: Pay = { salary: "2000", family: false, variable: "", start: "", regime: "general" };

export type PayReading = { salary: number | null; variable: number; start: string | null; invalid: { salary: boolean; variable: boolean } };

const largest = 1e9;

export function readAmount(text: string, locale: string) {
  if (!text.trim()) return { value: null, invalid: false };
  const value = parseNumber(text, locale);
  return value === null || value < 0 || value >= largest ? { value: null, invalid: true } : { value, invalid: false };
}

export function readPay(pay: Pay, locale: string): PayReading {
  const salary = readAmount(pay.salary, locale);
  const variable = readAmount(pay.variable, locale);
  const start = /^\d{4}-\d{2}-\d{2}$/.test(pay.start) ? pay.start : null;
  return { salary: salary.value, variable: variable.value ?? 0, start, invalid: { salary: salary.invalid, variable: variable.invalid } };
}

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function builtToday() {
  return new Date(builtDay() * 86_400_000).toISOString().slice(0, 10);
}

export function useToday() {
  return useBrowserValue(localToday, builtToday());
}

export function usePayFormats(lang: Lang, locale: string) {
  return useMemo(() => {
    const amounts = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const plain = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
    const typed = new Intl.NumberFormat(locale, { maximumFractionDigits: 2, useGrouping: false });
    const dayMonth = new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", timeZone: "UTC" });
    const monthYear = new Intl.DateTimeFormat(lang, { month: "long", year: "numeric", timeZone: "UTC" });
    const date = (iso: string) => new Date(`${iso}T00:00:00Z`);
    return {
      money: (value: number) => `S/ ${amounts.format(value)}`,
      plain: (value: number) => `S/ ${plain.format(value)}`,
      number: (value: number) => plain.format(value),
      typed: (value: number) => typed.format(value),
      dayMonth: (iso: string) => dayMonth.format(date(iso)),
      monthYear: (iso: string) => monthYear.format(date(iso)),
      month: (iso: string) => {
        const text = monthYear.format(date(iso));
        return text.charAt(0).toUpperCase() + text.slice(1);
      },
    };
  }, [lang, locale]);
}

function Hint({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="text-sm text-pretty text-muted-foreground">
      {children}
    </p>
  );
}

export function PayFields({
  id,
  pay,
  reading,
  allowance,
  from,
  latest,
  onChange,
}: {
  id: string;
  pay: Pay;
  reading: PayReading;
  allowance: string;
  from: string;
  latest: string;
  onChange: (pay: Pay) => void;
}) {
  const t = useMessages().components.peruPay;
  const set = (change: Partial<Pay>) => onChange({ ...pay, ...change });
  const items = regimes.map((value) => ({ value, label: t.regimes[value] }));

  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-salary`}>{t.salary}</Label>
        <NumberField
          id={`${id}-salary`}
          value={pay.salary}
          onChange={(salary) => set({ salary })}
          aria-invalid={reading.invalid.salary || undefined}
          aria-describedby={reading.invalid.salary ? `${id}-problem` : undefined}
          className="w-full text-left"
        />
      </div>
      <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
        <Checkbox className="mt-0.5" checked={pay.family} onCheckedChange={(checked) => set({ family: checked === true })} />
        {t.family(allowance)}
      </Label>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-variable`}>{t.variable}</Label>
        <NumberField
          id={`${id}-variable`}
          value={pay.variable}
          onChange={(variable) => set({ variable })}
          aria-invalid={reading.invalid.variable || undefined}
          aria-describedby={reading.invalid.variable ? `${id}-problem ${id}-variable-hint` : `${id}-variable-hint`}
          className="w-full text-left"
        />
        <Hint id={`${id}-variable-hint`}>{t.variableHint}</Hint>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-start`}>{t.start}</Label>
        <Input
          id={`${id}-start`}
          type="date"
          max={latest}
          value={pay.start}
          onChange={(event) => set({ start: event.target.value })}
          aria-describedby={`${id}-start-hint`}
          className="w-full tabular-nums sm:w-48"
        />
        <Hint id={`${id}-start-hint`}>{t.startHint(from)}</Hint>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-regime`}>{t.regime}</Label>
        <Select items={items} value={pay.regime} onValueChange={(regime) => regime && set({ regime })}>
          <SelectTrigger id={`${id}-regime`} aria-describedby={`${id}-regime-hint`} className="w-full [contain:inline-size]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Hint id={`${id}-regime-hint`}>{t.regimeHint}</Hint>
      </div>
    </>
  );
}

export function Breakdown({ rows, money }: { rows: { label: string; value: number; strong?: boolean }[]; money: (value: number) => string }) {
  return (
    <dl className="grid gap-2.5 border-t pt-5">
      {rows.map((row) => (
        <div key={row.label} className="flex items-baseline justify-between gap-4">
          <dt className={row.strong ? "font-medium" : "text-muted-foreground"}>{row.label}</dt>
          <dd className="font-medium whitespace-nowrap tabular-nums">{money(row.value)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ResultCard({
  label,
  value,
  shown,
  inputs,
  problem,
  problemId,
  children,
}: {
  label: string;
  value: number | null;
  shown: string;
  inputs: string;
  problem: string | null;
  problemId: string;
  children?: ReactNode;
}) {
  return (
    <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
      <div className="grid gap-1">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="grid min-w-0 gap-1">
            <span className="text-sm text-muted-foreground">{label}</span>
            <output htmlFor={inputs} aria-live="polite" className="text-4xl font-semibold tracking-tight break-all tabular-nums">
              {value === null ? <span className="text-muted-foreground/60">—</span> : shown}
            </output>
          </div>
          <CopyButton value={value === null ? "" : shown} />
        </div>
        {problem && (
          <p id={problemId} className="mt-1 text-pretty text-destructive">
            {problem}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}
