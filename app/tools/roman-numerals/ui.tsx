import { useId, useState } from "react";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Part, type Problem, readRoman } from "./logic";

const texts: Record<
  Lang,
  { label: string; problems: Record<Problem, string>; fix: (written: string, roman: string) => string }
> = {
  es: {
    label: "Número o número romano",
    problems: {
      range: "Los números romanos van del 1 al 3999.",
      decimals: "Los números romanos no tienen decimales.",
      letters: "Los números romanos solo usan I, V, X, L, C, D y M.",
      invalid: "No es un número romano válido.",
    },
    fix: (written, roman) => `${written} se escribe ${roman}.`,
  },
  pt: {
    label: "Número ou número romano",
    problems: {
      range: "Os números romanos vão de 1 a 3999.",
      decimals: "Os números romanos não têm casas decimais.",
      letters: "Os números romanos só usam I, V, X, L, C, D e M.",
      invalid: "Não é um número romano válido.",
    },
    fix: (written, roman) => `${written} se escreve ${roman}.`,
  },
  en: {
    label: "Number or Roman numeral",
    problems: {
      range: "Roman numerals go from 1 to 3999.",
      decimals: "Roman numerals have no decimals.",
      letters: "Roman numerals only use I, V, X, L, C, D and M.",
      invalid: "That's not a valid Roman numeral.",
    },
    fix: (written, roman) => `${written} is written ${roman}.`,
  },
};

function breakdown(roman: string, parts: Part[]) {
  if (parts.length < 2) return null;
  return `${roman} = ${parts.map((part) => part.roman).join(" + ")} = ${parts.map((part) => part.value).join(" + ")}`;
}

export default function RomanNumerals({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const [text, setText] = useState("1994");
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
    </div>
  );
}
