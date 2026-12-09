import { useEffect, useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { Undo2Icon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { takeText } from "~/lib/handoff";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type CleanCounts, type CleanOption, cleanOptions, cleanText, defaultCleanOptions } from "./logic";

export type Removed = Exclude<CleanOption, "brokenLines">;

const removedOrder: Removed[] = ["spaces", "emptyLines", "lineBreaks", "accents", "emojis"];

function changed(counts: CleanCounts) {
  return cleanOptions.some((option) => counts[option] > 0);
}

export default function TextCleaner({ lang }: { lang: Lang }) {
  const t = useMessages().tools["text-cleaner"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [text, setText] = useState("");
  const [previous, setPrevious] = useState<string | null>(null);
  const [options, setOptions] = useState(defaultCleanOptions);
  const [counts, setCounts] = useState<CleanCounts | null>(null);
  const number = (value: number) => formatNumber(value, locale);

  useEffect(() => {
    const handed = takeText();
    if (handed) setText(handed);
  }, []);

  function clean() {
    const result = cleanText(text, options);
    setCounts(result.counts);
    if (result.text === text) return;
    setPrevious(text);
    setText(result.text);
  }

  return (
    <div className="grid gap-4">
      <label htmlFor={id} className="sr-only">
        {t.label}
      </label>
      <Textarea
        id={id}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setPrevious(null);
          setCounts(null);
        }}
        placeholder={t.placeholder}
        className="min-h-64 p-4 md:text-base"
      />
      <fieldset className="min-w-0">
        <legend className="sr-only">{t.what}</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          {cleanOptions.map((option) => (
            <Label key={option} className="flex w-fit items-center gap-2 font-normal">
              <Checkbox
                checked={options[option]}
                onCheckedChange={(checked) => {
                  setOptions({ ...options, [option]: checked === true });
                  setCounts(null);
                }}
              />
              {t.options[option]}
            </Label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <MainButton disabled={!text} onClick={clean}>
          {t.clean}
        </MainButton>
        <div className="ml-auto flex items-center gap-2">
          {previous !== null && (
            <Button
              variant="ghost"
              onClick={() => {
                setText(previous);
                setPrevious(null);
                setCounts(null);
              }}
            >
              <Undo2Icon />
              {t.undo}
            </Button>
          )}
          <CopyButton value={text} />
        </div>
      </div>
      <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
        {counts && (changed(counts) ? t.summary(removedOrder.filter((option) => counts[option] > 0), counts, number) : t.nothing)}
      </p>
    </div>
  );
}
