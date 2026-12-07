import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { NumberField } from "~/components/number-field";
import { SeverityMark } from "~/components/severity-mark";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { keyed } from "~/lib/keys";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import { langs, type Lang } from "~/lib/paths";
import { isLength, lengthRange, numberRepeats, repeatedSlugs, slugLines } from "./logic";

type Row = { title: string; slug: string; repeated: boolean };

function Slugs({ id, rows }: { id: string; rows: Row[] }) {
  const t = useMessages().tools["slug-generator"].ui;
  const shown = rows.filter((row) => row.title);
  if (shown.length === 0) return null;
  const all = rows.some((row) => row.slug) ? rows.map((row) => row.slug).join("\n") : "";
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-4">
        <span id={`${id}-result`} className="text-sm font-medium">
          {t.result}
        </span>
        <CopyButton size="sm" value={all} label={shown.length > 1 ? t.copyAll : undefined} />
      </div>
      <ol
        aria-labelledby={`${id}-result`}
        translate="no"
        className="max-h-96 overflow-y-auto rounded-xl border bg-card px-5 py-4 font-mono text-sm leading-7 wrap-anywhere"
      >
        {keyed(shown, (row) => row.slug).map(({ key, item }) => (
          <li key={key}>
            {item.slug || <span className="font-sans text-muted-foreground">{t.empty}</span>}
            {item.repeated && <span className="ms-2 font-sans text-xs text-destructive">{t.repeatedMark}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function SlugGenerator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["slug-generator"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [text, setText] = useState("");
  const [removeShort, setRemoveShort] = useState(false);
  const [numbered, setNumbered] = useState(false);
  const [chosenLang, setChosenLang] = useState<Lang | null>(null);
  const slugLang = chosenLang ?? lang;
  const [lengthText, setLengthText] = useState("");
  const length = parseNumber(lengthText, locale);
  const lengthProblem = lengthText.trim() !== "" && !isLength(length);
  const maxLength = isLength(length) ? length : null;
  const lines = useMemo(() => slugLines(text, { lang: slugLang, removeShort, maxLength }), [text, slugLang, removeShort, maxLength]);
  const repeated = useMemo(() => repeatedSlugs(lines.filter((line) => line.title).map((line) => line.slug)), [lines]);
  const rows = useMemo<Row[]>(() => {
    if (!numbered || repeated.size === 0) return lines.map((line) => ({ ...line, repeated: repeated.has(line.slug) }));
    const slugs = numberRepeats(
      lines.map((line) => (line.title ? line.slug : "")),
      maxLength,
    );
    return lines.map((line, index) => ({ ...line, slug: slugs[index], repeated: false }));
  }, [lines, repeated, numbered, maxLength]);
  const example = repeated.values().next().value;

  return (
    <div className="grid gap-5">
      <div>
        <label htmlFor={`${id}-titles`} className="sr-only">
          {t.label}
        </label>
        <Textarea
          id={`${id}-titles`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={t.placeholder}
          className="min-h-48 p-4 md:text-base"
        />
      </div>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-length`}>{t.maxLength}</Label>
            <NumberField
              id={`${id}-length`}
              value={lengthText}
              onChange={setLengthText}
              inputMode="numeric"
              placeholder={t.noLimit}
              aria-invalid={lengthProblem || undefined}
              aria-describedby={lengthProblem ? `${id}-range` : undefined}
              className="h-9.5 w-28 text-left"
            />
          </div>
          <div className="grid gap-2">
            <span id={`${id}-language`} className="text-sm font-medium">
              {t.language}
            </span>
            <SegmentedControl
              aria-labelledby={`${id}-language`}
              value={slugLang}
              onValueChange={setChosenLang}
              options={langs.map((value) => ({ value, label: t.languages[value] }))}
            />
          </div>
          <Label className="min-h-9.5 font-normal">
            <Checkbox checked={removeShort} onCheckedChange={(checked) => setRemoveShort(checked === true)} />
            {t.shortWords}
          </Label>
        </div>
        {lengthProblem ? (
          <p id={`${id}-range`} className="text-sm text-destructive">
            {t.range(formatNumber(lengthRange.min, locale), formatNumber(lengthRange.max, locale))}
          </p>
        ) : (
          <p className="text-sm text-pretty text-muted-foreground">{removeShort ? t.removes[slugLang] : t.languageHint}</p>
        )}
      </div>
      {example && (
        <div className="grid gap-2">
          <p aria-live="polite" className="flex items-start gap-2 text-sm text-pretty">
            <span aria-hidden="true">
              <SeverityMark severity="warning" label="" />
            </span>
            {t.repeated}
          </p>
          <Label className="w-fit ps-7 font-normal">
            <Checkbox checked={numbered} onCheckedChange={(checked) => setNumbered(checked === true)} />
            {t.numberRepeats(example)}
          </Label>
        </div>
      )}
      <Slugs id={id} rows={rows} />
    </div>
  );
}
