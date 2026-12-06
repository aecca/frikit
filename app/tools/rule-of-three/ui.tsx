import { useState } from "react";
import { NumberField } from "~/components/number-field";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Mode, resultDigits, ruleOfThree, showNumber, working } from "./logic";

const texts = {
  es: {
    mode: "Tipo de proporción",
    direct: "Directa",
    inverse: "Inversa",
    hints: { direct: "Si uno sube, el otro también.", inverse: "Si uno sube, el otro baja." },
    a: "Valor conocido",
    b: "Valor que le corresponde",
    c: "Valor nuevo",
  },
  pt: {
    mode: "Tipo de proporção",
    direct: "Direta",
    inverse: "Inversa",
    hints: { direct: "Se um sobe, o outro também sobe.", inverse: "Se um sobe, o outro desce." },
    a: "Valor conhecido",
    b: "Valor correspondente",
    c: "Valor novo",
  },
  en: {
    mode: "Kind of proportion",
    direct: "Direct",
    inverse: "Inverse",
    hints: { direct: "If one goes up, so does the other.", inverse: "If one goes up, the other goes down." },
    a: "Known value",
    b: "Matching value",
    c: "New value",
  },
};

function Arrow() {
  return (
    <span aria-hidden className="text-muted-foreground">
      →
    </span>
  );
}

export default function RuleOfThree({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const [mode, setMode] = useState<Mode>("direct");
  const [values, setValues] = useState({ a: "3", b: "12", c: "5" });
  const a = parseNumber(values.a, locale);
  const b = parseNumber(values.b, locale);
  const c = parseNumber(values.c, locale);
  const x = ruleOfThree(mode, a, b, c);
  const result = x === null ? null : showNumber(x, locale, resultDigits(x));
  const steps =
    a === null || b === null || c === null
      ? null
      : working(mode, a, b, c, (value) => showNumber(value, locale, 10)) + (result === null ? "" : ` = ${result}`);

  return (
    <div className="grid gap-8">
      <div className="grid gap-2">
        <SegmentedControl
          aria-label={t.mode}
          value={mode}
          onValueChange={setMode}
          options={[
            { value: "direct", label: t.direct },
            { value: "inverse", label: t.inverse },
          ]}
        />
        <p className="text-sm text-muted-foreground">{t.hints[mode]}</p>
      </div>
      <div className="grid gap-5">
        <div className="grid gap-3">
          <div className="flex items-center gap-4">
            <NumberField label={t.a} value={values.a} onChange={(next) => setValues({ ...values, a: next })} />
            <Arrow />
            <NumberField label={t.b} value={values.b} onChange={(next) => setValues({ ...values, b: next })} />
          </div>
          <div className="flex items-center gap-4">
            <NumberField label={t.c} value={values.c} onChange={(next) => setValues({ ...values, c: next })} />
            <Arrow />
            <output className="min-w-28 pr-3 text-right text-3xl font-semibold tracking-tight break-all tabular-nums">
              {result ?? <span className="text-muted-foreground/60">—</span>}
            </output>
          </div>
        </div>
        <p className="min-h-6 text-muted-foreground tabular-nums">{steps}</p>
      </div>
    </div>
  );
}
