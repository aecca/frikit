import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { NumberField } from "~/components/number-field";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { keyed } from "~/lib/keys";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import { langs, type Lang } from "~/lib/paths";
import { isLength, lengthRange, slugLines } from "./logic";

type Row = { title: string; slug: string };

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
          <li key={key}>{item.slug || <span className="font-sans text-muted-foreground">{t.empty}</span>}</li>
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
  const [chosenShortLang, setShortLang] = useState<Lang | null>(null);
  const shortLang = chosenShortLang ?? lang;
  const [lengthText, setLengthText] = useState("");
  const length = parseNumber(lengthText, locale);
  const lengthProblem = lengthText.trim() !== "" && !isLength(length);
  const maxLength = isLength(length) ? length : null;
  const shortWords = removeShort ? shortLang : null;
  const rows = useMemo(() => slugLines(text, { shortWords, maxLength }), [text, shortWords, maxLength]);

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
          <div className="flex min-h-9.5 flex-wrap items-center gap-x-5 gap-y-3">
            <Label className="font-normal">
              <Checkbox checked={removeShort} onCheckedChange={(checked) => setRemoveShort(checked === true)} />
              {t.shortWords}
            </Label>
            {removeShort && (
              <SegmentedControl
                aria-label={t.language}
                value={shortLang}
                onValueChange={setShortLang}
                options={langs.map((value) => ({ value, label: t.languages[value] }))}
              />
            )}
          </div>
        </div>
        {lengthProblem ? (
          <p id={`${id}-range`} className="text-sm text-destructive">
            {t.range(formatNumber(lengthRange.min, locale), formatNumber(lengthRange.max, locale))}
          </p>
        ) : (
          removeShort && <p className="text-sm text-muted-foreground">{t.removes[shortLang]}</p>
        )}
      </div>
      <Slugs id={id} rows={rows} />
    </div>
  );
}
