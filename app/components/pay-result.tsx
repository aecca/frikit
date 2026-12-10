import { type ReactNode, useMemo } from "react";
import { CopyButton } from "~/components/copy-button";
import { LinkButton } from "~/components/link-button";
import { builtDay, useBrowserValue } from "~/lib/browser";
import { numberText } from "~/lib/link-state";
import { parseNumber } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";

const largest = 1e9;

export function readAmount(text: string, locale: string) {
  if (!text.trim()) return { value: null, invalid: false };
  const value = parseNumber(text, locale);
  return value === null || value < 0 || value >= largest ? { value: null, invalid: true } : { value, invalid: false };
}

export const amountField = numberText((text, locale) => readAmount(text, locale).value);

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

export function usePayFormats(lang: Lang, locale: string, prefix: string) {
  return useMemo(() => {
    const amounts = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const plain = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
    const typed = new Intl.NumberFormat(locale, { maximumFractionDigits: 2, useGrouping: false });
    const dayMonth = new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", timeZone: "UTC" });
    const monthYear = new Intl.DateTimeFormat(lang, { month: "long", year: "numeric", timeZone: "UTC" });
    const fullDate = new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    const date = (iso: string) => new Date(`${iso}T00:00:00Z`);
    const signed = (value: number, digits: Intl.NumberFormat) => `${value < 0 ? "-" : ""}${prefix}${digits.format(Math.abs(value))}`;
    return {
      money: (value: number) => signed(value, amounts),
      plain: (value: number) => signed(value, plain),
      number: (value: number) => plain.format(value),
      typed: (value: number) => typed.format(value),
      dayMonth: (iso: string) => dayMonth.format(date(iso)),
      monthYear: (iso: string) => monthYear.format(date(iso)),
      dayMonthYear: (iso: string) => fullDate.format(date(iso)),
      month: (iso: string) => {
        const text = monthYear.format(date(iso));
        return text.charAt(0).toUpperCase() + text.slice(1);
      },
    };
  }, [lang, locale, prefix]);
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
  link,
  children,
}: {
  label: string;
  value: number | null;
  shown: string;
  inputs: string;
  problem: string | null;
  problemId: string;
  link: string;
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
          <div className="flex flex-wrap gap-2">
            <CopyButton value={value === null ? "" : shown} />
            <LinkButton link={link} />
          </div>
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
