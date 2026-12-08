import { useId, useState } from "react";
import { LinkButton } from "~/components/link-button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useMessages } from "~/i18n/context";
import { useLinkState } from "~/lib/link-state";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { linkFields, start } from "./link";
import { type Part, readRoman } from "./logic";

function breakdown(roman: string, parts: Part[]) {
  if (parts.length < 2) return null;
  return `${roman} = ${parts.map((part) => part.roman).join(" + ")} = ${parts.map((part) => part.value).join(" + ")}`;
}

export default function RomanNumerals({ lang }: { lang: Lang }) {
  const t = useMessages().tools["roman-numerals"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [text, setText] = useState(start.value);
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: { value: text },
    defaults: start,
    apply: (found) => setText(found.value ?? start.value),
  });
  const reading = readRoman(text, locale);
  const result = reading.kind === "number" ? reading.roman : reading.kind === "roman" ? String(reading.value) : null;
  const invalid = reading.kind === "fix" || reading.kind === "problem";
  const detail =
    reading.kind === "number" || reading.kind === "roman"
      ? breakdown(reading.roman, reading.parts)
      : reading.kind === "fix"
        ? t.fix(reading.written, reading.roman)
        : reading.kind === "problem"
          ? t.problems[reading.problem]
          : null;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Label htmlFor={id}>{t.label}</Label>
        <Input
          id={id}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onFocus={(event) => event.target.select()}
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-detail` : undefined}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          className="h-10 max-w-xs md:text-base"
        />
      </div>
      <output htmlFor={id} className="grid gap-2">
        <span className="text-3xl font-semibold tracking-tight break-all tabular-nums">
          {result ?? <span className="text-muted-foreground/60">—</span>}
        </span>
        <span id={`${id}-detail`} className={invalid ? "min-h-6 text-destructive" : "min-h-6 text-muted-foreground"}>
          {detail}
        </span>
      </output>
      <div className="flex flex-wrap gap-2">
        <LinkButton link={link} />
      </div>
    </div>
  );
}
