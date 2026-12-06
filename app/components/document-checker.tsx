import { useId, useMemo, useState, type ReactNode } from "react";
import { CopyButton } from "~/components/copy-button";
import { StatusMark } from "~/components/status-mark";
import { Textarea } from "~/components/ui/textarea";
import type { DocumentProblem, InvalidDocument } from "~/lib/documents";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang, Localized } from "~/lib/paths";

export type CheckedDocument = { valid: true; formatted: string; detail?: string } | InvalidDocument;

type Texts = {
  valid: string;
  invalid: string;
  summary: (valid: number, total: number, show: (value: number) => string) => string;
  copyValid: string;
  problems: Record<DocumentProblem, string>;
};

const texts: Localized<Texts> = {
  es: {
    valid: "Válido",
    invalid: "No válido",
    summary: (valid, total, show) => (total === 1 ? (valid ? "Es válido" : "No es válido") : `${show(valid)} de ${show(total)} válidos`),
    copyValid: "Copiar válidos",
    problems: {
      characters: "Tiene caracteres que no van",
      length: "No tiene el largo correcto",
      format: "No tiene la forma de este documento",
      prefix: "No empieza como debe",
      date: "La fecha que lleva no existe",
      repeated: "Tiene todos los dígitos iguales",
      checkDigit: "El dígito verificador no coincide",
    },
  },
  pt: {
    valid: "Válido",
    invalid: "Inválido",
    summary: (valid, total, show) => (total === 1 ? (valid ? "É válido" : "Não é válido") : `${show(valid)} de ${show(total)} válidos`),
    copyValid: "Copiar válidos",
    problems: {
      characters: "Tem caracteres que não deveriam estar ali",
      length: "Não tem o tamanho correto",
      format: "Não tem o formato deste documento",
      prefix: "Não começa como deveria",
      date: "A data que ele contém não existe",
      repeated: "Tem todos os dígitos iguais",
      checkDigit: "O dígito verificador não confere",
    },
  },
  en: {
    valid: "Valid",
    invalid: "Not valid",
    summary: (valid, total, show) => (total === 1 ? (valid ? "It's valid" : "It's not valid") : `${show(valid)} of ${show(total)} valid`),
    copyValid: "Copy valid ones",
    problems: {
      characters: "Has characters that don't belong",
      length: "Wrong length",
      format: "Doesn't have this document's format",
      prefix: "Doesn't start the right way",
      date: "The date in it doesn't exist",
      repeated: "All its digits are the same",
      checkDigit: "The check digit doesn't match",
    },
  },
};

const feminine: Localized<Partial<Texts>> = {
  es: {
    valid: "Válida",
    invalid: "No válida",
    summary: (valid, total, show) => (total === 1 ? (valid ? "Es válida" : "No es válida") : `${show(valid)} de ${show(total)} válidas`),
    copyValid: "Copiar válidas",
  },
  pt: {
    valid: "Válida",
    invalid: "Inválida",
    summary: (valid, total, show) => (total === 1 ? (valid ? "É válida" : "Não é válida") : `${show(valid)} de ${show(total)} válidas`),
    copyValid: "Copiar válidas",
  },
  en: {},
};

export function DocumentChecker({
  lang,
  label,
  placeholder,
  check,
  feminine: isFeminine = false,
  children,
}: {
  lang: Lang;
  label: string;
  placeholder: string;
  check: (value: string) => CheckedDocument;
  feminine?: boolean;
  children?: ReactNode;
}) {
  const t = isFeminine ? { ...texts[lang], ...feminine[lang] } : texts[lang];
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
              <CopyButton lang={lang} size="sm" value={validValues.join("\n")} label={t.copyValid} />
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
