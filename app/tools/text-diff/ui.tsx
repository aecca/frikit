import { useEffect, useId, useMemo, useState } from "react";
import { StatusMark } from "~/components/status-mark";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { compareTexts, type DiffMode, type DiffPart } from "./logic";

export type Count = (value: number) => string;

const removedClass = "bg-destructive/15 line-through decoration-destructive/70";
const addedClass = "bg-success/15 underline decoration-success/70 underline-offset-[3px]";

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
  const t = useMessages().tools["text-diff"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [before, setBefore] = useState("");
  const [after, setAfter] = useState("");
  const [mode, setMode] = useState<DiffMode>("words");
  const [compared, setCompared] = useState({ before, after });
  const number = (value: number) => formatNumber(value, locale);

  useEffect(() => {
    const timer = setTimeout(() => setCompared({ before, after }), 250);
    return () => clearTimeout(timer);
  }, [before, after]);

  const result = useMemo(
    () => (compared.before.trim() && compared.after.trim() ? compareTexts(compared.before, compared.after, mode) : null),
    [compared, mode],
  );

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
