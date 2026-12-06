import { useId, useMemo, useState, type ReactNode } from "react";
import { CopyButton } from "~/components/copy-button";
import { StatusMark } from "~/components/status-mark";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import type { DocumentProblem, InvalidDocument } from "~/lib/documents";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";

export type CheckedDocument = { valid: true; formatted: string; detail?: string } | InvalidDocument;

export type Texts = {
  valid: string;
  invalid: string;
  summary: (valid: number, total: number, show: (value: number) => string) => string;
  copyValid: string;
  problems: Record<DocumentProblem, string>;
};

export function DocumentChecker({
  lang,
  label,
  placeholder,
  check,
  feminine = false,
  children,
}: {
  lang: Lang;
  label: string;
  placeholder: string;
  check: (value: string) => CheckedDocument;
  feminine?: boolean;
  children?: ReactNode;
}) {
  const { documentChecker, documentCheckerFeminine } = useMessages().components;
  const t = feminine ? { ...documentChecker, ...documentCheckerFeminine } : documentChecker;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [text, setText] = useState("");
  const rows = useMemo(
    () =>
      text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 5000)
        .map((input) => ({ input, result: check(input) })),
    [text, check],
  );
  const validValues = rows.flatMap((row) => (row.result.valid ? [row.result.formatted] : []));

  return (
    <div className="grid gap-8">
      <div>
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <Textarea
          id={id}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          className="min-h-36 tabular-nums"
        />
      </div>
      {rows.length > 0 && (
        <section aria-live="polite">
          <div className="flex min-h-8 items-center justify-between gap-3">
            <p className="font-medium">{t.summary(validValues.length, rows.length, (value) => value.toLocaleString(locale))}</p>
            {rows.length > 1 && validValues.length > 0 && (
              <CopyButton size="sm" value={validValues.join("\n")} label={t.copyValid} />
            )}
          </div>
          <ul className="mt-3 grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[1.25rem_minmax(11rem,max-content)_minmax(0,1fr)] sm:gap-x-8">
            {rows.map((row, index) => (
              <li key={index} className="col-span-full grid grid-cols-subgrid py-2">
                <span className="pt-0.5">
                  <StatusMark ok={row.result.valid} label={row.result.valid ? t.valid : t.invalid} />
                </span>
                <span className="font-medium break-all tabular-nums">
                  {row.result.valid ? row.result.formatted : row.input}
                </span>
                <span className="col-start-2 text-muted-foreground sm:col-start-auto">
                  {row.result.valid ? (row.result.detail ?? t.valid) : t.problems[row.result.problem]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {children}
    </div>
  );
}
