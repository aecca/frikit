import { useState } from "react";
import { NumberField } from "~/components/number-field";
import { useMessages } from "~/i18n/context";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { percentChange, percentOf, whatPercent } from "./logic";

type Pair = { a: string; b: string };

function Row({
  parts: [before, between, after],
  labels: [labelA, labelB],
  value,
  onChange,
  result,
}: {
  parts: string[];
  labels: [string, string];
  value: Pair;
  onChange: (value: Pair) => void;
  result: string | null;
}) {
  return (
    <div className="grid gap-3 py-6 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-center sm:gap-8">
      <p className="flex flex-wrap items-center gap-2 text-base sm:text-[17px]">
        {before}
        <NumberField className="w-20 sm:w-28" label={labelA} value={value.a} onChange={(a) => onChange({ ...value, a })} />
        {between}
        <span className="flex items-center gap-1 whitespace-nowrap">
          <NumberField className="w-20 sm:w-28" label={labelB} value={value.b} onChange={(b) => onChange({ ...value, b })} />
          {after}
        </span>
      </p>
      <output className="text-3xl font-semibold tracking-tight tabular-nums sm:text-right">
        {result ?? <span className="text-muted-foreground/60">—</span>}
      </output>
    </div>
  );
}

export default function PercentageCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools.percentage.ui;
  const locale = useNumberLocale(lang);
  const [first, setFirst] = useState({ a: "15", b: "200" });
  const [second, setSecond] = useState({ a: "30", b: "200" });
  const [third, setThird] = useState({ a: "200", b: "250" });
  const number = (value: number) => formatNumber(value, locale);

  function calculate({ a, b }: Pair, operation: (a: number, b: number) => number | null) {
    const left = parseNumber(a, locale);
    const right = parseNumber(b, locale);
    return left === null || right === null ? null : operation(left, right);
  }

  const share = calculate(first, percentOf);
  const percent = calculate(second, whatPercent);
  const change = calculate(third, percentChange);

  return (
    <div className="divide-y">
      <Row
        parts={t.first}
        labels={[t.percent, t.number]}
        value={first}
        onChange={setFirst}
        result={share === null ? null : number(share)}
      />
      <Row
        parts={t.second}
        labels={[t.part, t.total]}
        value={second}
        onChange={setSecond}
        result={percent === null ? null : `${number(percent)} %`}
      />
      <Row
        parts={t.third}
        labels={[t.from, t.to]}
        value={third}
        onChange={setThird}
        result={change === null ? null : `${change > 0 ? "+" : change < 0 ? "−" : ""}${number(Math.abs(change))} %`}
      />
    </div>
  );
}
