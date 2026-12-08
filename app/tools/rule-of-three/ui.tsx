import { useState } from "react";
import { LinkButton } from "~/components/link-button";
import { NumberField } from "~/components/number-field";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { useLinkState } from "~/lib/link-state";
import { parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { linkFields, start, type Values, valuesFrom } from "./link";
import { type Mode, resultDigits, ruleOfThree, showNumber, working } from "./logic";

function Arrow() {
  return (
    <span aria-hidden className="text-muted-foreground">
      →
    </span>
  );
}

export default function RuleOfThree({ lang }: { lang: Lang }) {
  const t = useMessages().tools["rule-of-three"].ui;
  const locale = useNumberLocale(lang);
  const [mode, setMode] = useState<Mode>(start.mode);
  const [values, setValues] = useState<Values>({ a: start.a, b: start.b, c: start.c });
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: { mode, ...values },
    defaults: start,
    apply: (found) => {
      const next = valuesFrom(found);
      setMode(next.mode);
      setValues({ a: next.a, b: next.b, c: next.c });
    },
  });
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
      <div className="flex flex-wrap gap-2">
        <LinkButton link={link} />
      </div>
    </div>
  );
}
