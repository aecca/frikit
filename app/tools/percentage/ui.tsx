import { type ReactNode, useState } from "react";
import { NumberField } from "~/components/number-field";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { percentChange, percentOf, whatPercent } from "./logic";

function Tail({ children }: { children: ReactNode }) {
  return <span className="flex items-center gap-1 whitespace-nowrap">{children}</span>;
}

const texts = {
  es: {
    first: (a: ReactNode, b: ReactNode) => <>¿Cuánto es el {a} % de <Tail>{b}?</Tail></>,
    second: (a: ReactNode, b: ReactNode) => <>¿Qué porcentaje es {a} de <Tail>{b}?</Tail></>,
    third: (a: ReactNode, b: ReactNode) => <>¿Cuánto cambia de {a} a <Tail>{b}?</Tail></>,
    percent: "Porcentaje",
    number: "Número",
    part: "Parte",
    total: "Total",
    from: "Valor inicial",
    to: "Valor final",
  },
  pt: {
    first: (a: ReactNode, b: ReactNode) => <>Quanto é {a} % de <Tail>{b}?</Tail></>,
    second: (a: ReactNode, b: ReactNode) => <>{a} é quantos por cento de <Tail>{b}?</Tail></>,
    third: (a: ReactNode, b: ReactNode) => <>Quanto muda de {a} para <Tail>{b}?</Tail></>,
    percent: "Porcentagem",
    number: "Número",
    part: "Parte",
    total: "Total",
    from: "Valor inicial",
    to: "Valor final",
  },
  en: {
    first: (a: ReactNode, b: ReactNode) => <>What is {a} % of <Tail>{b}?</Tail></>,
    second: (a: ReactNode, b: ReactNode) => <>{a} is what percent of <Tail>{b}?</Tail></>,
    third: (a: ReactNode, b: ReactNode) => <>What is the change from {a} to <Tail>{b}?</Tail></>,
    percent: "Percent",
    number: "Number",
    part: "Part",
    total: "Total",
    from: "Starting value",
    to: "Final value",
  },
};

function Row({ question, result }: { question: ReactNode; result: string | null }) {
  return (
    <div className="grid gap-3 py-6 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-center sm:gap-8">
      <p className="flex flex-wrap items-center gap-2 text-base sm:text-[17px]">{question}</p>
      <output className="text-3xl font-semibold tracking-tight tabular-nums sm:text-right">
        {result ?? <span className="text-muted-foreground/60">—</span>}
      </output>
    </div>
  );
}

export default function PercentageCalculator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const [first, setFirst] = useState({ a: "15", b: "200" });
  const [second, setSecond] = useState({ a: "30", b: "200" });
  const [third, setThird] = useState({ a: "200", b: "250" });
  const read = (value: string) => parseNumber(value, locale);
  const show = (value: number | null, suffix = "") => (value === null ? null : `${formatNumber(value, locale)}${suffix}`);

  const firstA = read(first.a);
  const firstB = read(first.b);
  const secondA = read(second.a);
  const secondB = read(second.b);
  const thirdA = read(third.a);
  const thirdB = read(third.b);
  const change = thirdA === null || thirdB === null ? null : percentChange(thirdA, thirdB);

  return (
    <div className="divide-y">
      <Row
        question={t.first(
          <NumberField className="w-20 sm:w-28" label={t.percent} value={first.a} onChange={(a) => setFirst({ ...first, a })} />,
          <NumberField className="w-20 sm:w-28" label={t.number} value={first.b} onChange={(b) => setFirst({ ...first, b })} />,
        )}
        result={firstA === null || firstB === null ? null : show(percentOf(firstA, firstB))}
      />
      <Row
        question={t.second(
          <NumberField className="w-20 sm:w-28" label={t.part} value={second.a} onChange={(a) => setSecond({ ...second, a })} />,
          <NumberField className="w-20 sm:w-28" label={t.total} value={second.b} onChange={(b) => setSecond({ ...second, b })} />,
        )}
        result={secondA === null || secondB === null ? null : show(whatPercent(secondA, secondB), " %")}
      />
      <Row
        question={t.third(
          <NumberField className="w-20 sm:w-28" label={t.from} value={third.a} onChange={(a) => setThird({ ...third, a })} />,
          <NumberField className="w-20 sm:w-28" label={t.to} value={third.b} onChange={(b) => setThird({ ...third, b })} />,
        )}
        result={
          change === null
            ? null
            : `${change > 0 ? "+" : change < 0 ? "−" : ""}${formatNumber(Math.abs(change), locale)} %`
        }
      />
    </div>
  );
}
