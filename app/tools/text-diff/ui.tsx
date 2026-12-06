import { useEffect, useId, useRef, useState } from "react";
import { StatusMark } from "~/components/status-mark";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Comparison, compareTexts, type DiffMode, type DiffPart } from "./logic";

type Count = (value: number) => string;

const removedClass = "bg-destructive/15 line-through decoration-destructive/70";
const addedClass = "bg-success/15 underline decoration-success/70 underline-offset-[3px]";

const texts = {
  es: {
    before: "Antes",
    after: "Después",
    beforePlaceholder: "Pega el texto original",
    afterPlaceholder: "Pega el texto nuevo",
    compareBy: "Comparar por",
    modes: { words: "Palabras", lines: "Líneas" },
    same: "Son iguales",
    changes: (count: number, number: Count) => (count === 1 ? "1 cambio" : `${number(count)} cambios`),
    counts: ({ mode, added, removed }: Comparison, number: Count) => {
      const noun = mode === "words" ? ["palabra", "palabras"] : ["línea", "líneas"];
      const items: string[] = [];
      if (added) items.push(`${number(added)} ${noun[added === 1 ? 0 : 1]} ${added === 1 ? "agregada" : "agregadas"}`);
      if (removed) {
        const what = added ? "" : `${noun[removed === 1 ? 0 : 1]} `;
        items.push(`${number(removed)} ${what}${removed === 1 ? "quitada" : "quitadas"}`);
      }
      return items;
    },
    tooLong: "Es mucho texto para comparar por palabras, así que se comparó por líneas.",
  },
  pt: {
    before: "Antes",
    after: "Depois",
    beforePlaceholder: "Cole o texto original",
    afterPlaceholder: "Cole o texto novo",
    compareBy: "Comparar por",
    modes: { words: "Palavras", lines: "Linhas" },
    same: "São iguais",
    changes: (count: number, number: Count) => (count === 1 ? "1 alteração" : `${number(count)} alterações`),
    counts: ({ mode, added, removed }: Comparison, number: Count) => {
      const noun = mode === "words" ? ["palavra", "palavras"] : ["linha", "linhas"];
      const items: string[] = [];
      if (added) {
        items.push(`${number(added)} ${noun[added === 1 ? 0 : 1]} ${added === 1 ? "adicionada" : "adicionadas"}`);
      }
      if (removed) {
        const what = added ? "" : `${noun[removed === 1 ? 0 : 1]} `;
        items.push(`${number(removed)} ${what}${removed === 1 ? "removida" : "removidas"}`);
      }
      return items;
    },
    tooLong: "É texto demais para comparar por palavras, então a comparação foi feita por linhas.",
  },
  en: {
    before: "Before",
    after: "After",
    beforePlaceholder: "Paste the original text",
    afterPlaceholder: "Paste the new text",
    compareBy: "Compare by",
    modes: { words: "Words", lines: "Lines" },
    same: "They're the same",
    changes: (count: number, number: Count) => (count === 1 ? "1 change" : `${number(count)} changes`),
    counts: ({ mode, added, removed }: Comparison, number: Count) => {
      const noun = mode === "words" ? ["word", "words"] : ["line", "lines"];
      const items: string[] = [];
      if (added) items.push(`${number(added)} ${noun[added === 1 ? 0 : 1]} added`);
      if (removed) items.push(`${number(removed)} ${added ? "" : `${noun[removed === 1 ? 0 : 1]} `}removed`);
      return items;
    },
    tooLong: "There's too much text to compare word by word, so it was compared line by line.",
  },
};

function WordParts({ parts }: { parts: DiffPart[] }) {
  return (
    <div className="rounded-lg border bg-card p-4 text-base leading-relaxed break-words whitespace-pre-wrap">
      {parts.map((part, index) =>
        part.type === "removed" ? (
          <del key={index} className={`rounded-sm ${removedClass}`}>
            {part.text}
          </del>
        ) : part.type === "added" ? (
          <ins key={index} className={`rounded-sm [del+&]:ml-1 ${addedClass}`}>
            {part.text}
          </ins>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </div>
  );
}

function LineParts({ parts }: { parts: DiffPart[] }) {
  return (
    <div className="rounded-lg border bg-card py-4 text-base leading-relaxed break-words whitespace-pre-wrap">
      {parts.map((part, index) => {
        const lines = part.text
          .split("\n")
          .slice(0, -1)
          .map((line, row) => (
            <span key={row} className="block px-4">
              {line || " "}
            </span>
          ));
        if (part.type === "removed") {
          return (
            <del key={index} className={`block ${removedClass}`}>
              {lines}
            </del>
          );
        }
        if (part.type === "added") {
          return (
            <ins key={index} className={`block ${addedClass}`}>
              {lines}
            </ins>
          );
        }
        return <div key={index}>{lines}</div>;
      })}
    </div>
  );
}

export default function TextDiff({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const [before, setBefore] = useState("");
  const [after, setAfter] = useState("");
  const [mode, setMode] = useState<DiffMode>("words");
  const [result, setResult] = useState<Comparison | null>(null);
  const lastMode = useRef(mode);
  const number = (value: number) => formatNumber(value, locale);

  useEffect(() => {
    const delay = lastMode.current === mode ? 250 : 0;
    lastMode.current = mode;
    const timer = setTimeout(
      () => setResult(before.trim() && after.trim() ? compareTexts(before, after, mode) : null),
      delay,
    );
    return () => clearTimeout(timer);
  }, [before, after, mode]);

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="grid content-start gap-2">
          <Label htmlFor={`${id}-before`}>{t.before}</Label>
          <Textarea
            id={`${id}-before`}
            value={before}
            onChange={(event) => setBefore(event.target.value)}
            placeholder={t.beforePlaceholder}
            className="min-h-48 p-4 md:text-base"
          />
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor={`${id}-after`}>{t.after}</Label>
          <Textarea
            id={`${id}-after`}
            value={after}
            onChange={(event) => setAfter(event.target.value)}
            placeholder={t.afterPlaceholder}
            className="min-h-48 p-4 md:text-base"
          />
        </div>
      </div>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div aria-live="polite" className="min-w-0">
            {result &&
              (result.changes === 0 ? (
                <p className="flex items-center gap-2 font-medium">
                  <span aria-hidden="true">
                    <StatusMark ok label={t.same} />
                  </span>
                  {t.same}
                </p>
              ) : (
                <p className="tabular-nums">
                  <span className="font-medium">{t.changes(result.changes, number)}</span>
                  <span className="text-muted-foreground">
                    {t.counts(result, number)
                      .map((item) => ` · ${item}`)
                      .join("")}
                  </span>
                </p>
              ))}
          </div>
          <SegmentedControl
            aria-label={t.compareBy}
            value={mode}
            onValueChange={setMode}
            options={[
              { value: "words", label: t.modes.words },
              { value: "lines", label: t.modes.lines },
            ]}
          />
        </div>
        {result?.fallback && <p className="text-sm text-muted-foreground">{t.tooLong}</p>}
        {result &&
          result.changes > 0 &&
          (result.mode === "words" ? <WordParts parts={result.parts} /> : <LineParts parts={result.parts} />)}
      </div>
    </div>
  );
}
