import { useState } from "react";
import { ArrowLeftRightIcon } from "~/components/icons";
import { LinkButton } from "~/components/link-button";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { useMessages } from "~/i18n/context";
import { useLinkState } from "~/lib/link-state";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { linkFields, linkValues, type Pair, pairFrom, type Side, startingPair } from "./link";
import {
  convert,
  formatValue,
  isTemperature,
  type Magnitude,
  magnitudes,
  temperatureFormula,
  type TemperatureUnit,
  type Unit,
  unitsOf,
} from "./logic";

export type Texts = {
  magnitude: string;
  magnitudes: Record<Magnitude, string>;
  unit: string;
  swap: string;
  units: Record<Unit, string>;
  one: Record<Exclude<Unit, TemperatureUnit>, string>;
};

function withUnit(pair: Pair, side: Side, unit: Unit): Pair {
  const other = side === "from" ? pair.to : pair.from;
  const otherUnit = other === unit ? pair[side] : other;
  return side === "from" ? { ...pair, from: unit, to: otherUnit } : { ...pair, from: otherUnit, to: unit };
}

function Converter({
  lang,
  locale,
  magnitude,
  pair,
  link,
  onChange,
}: {
  lang: Lang;
  locale: string;
  magnitude: Magnitude;
  pair: Pair;
  link: string;
  onChange: (pair: Pair) => void;
}) {
  const t = useMessages().tools["unit-converter"].ui;
  const items = unitsOf(magnitude).map((unit) => ({ value: unit, label: t.units[unit] }));
  const amount = parseNumber(pair.text, locale);
  const [source, target] = pair.source === "from" ? [pair.from, pair.to] : [pair.to, pair.from];
  const converted = amount === null ? null : convert(amount, source, target);
  const other = converted === null || !Number.isFinite(converted) ? "" : formatValue(converted, locale);
  const shown = { from: pair.source === "from" ? pair.text : other, to: pair.source === "to" ? pair.text : other };

  function note(from: Unit, to: Unit) {
    if (isTemperature(from) && isTemperature(to)) return temperatureFormula(from, to, formatNumber(273.15, locale));
    if (isTemperature(from) || isTemperature(to) || from === to) return null;
    const name = t.units[to];
    return `1 ${t.one[from]} = ${formatValue(convert(1, from, to), locale)} ${name.charAt(0).toLocaleLowerCase(lang)}${name.slice(1)}`;
  }

  function side(name: Side) {
    const unit = pair[name];
    return (
      <div className="grid content-start gap-2">
        <NumberField
          label={t.units[unit]}
          value={shown[name]}
          onChange={(text) => onChange({ ...pair, source: name, text })}
          inputMode={magnitude === "temperature" ? "text" : "decimal"}
          className="w-full text-left"
        />
        <Select items={items} value={unit} onValueChange={(next) => next && onChange(withUnit(pair, name, next))}>
          <SelectTrigger aria-label={t.unit} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }

  const line = note(pair.from, pair.to);

  return (
    <div className="grid max-w-2xl gap-5">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-4">
        {side("from")}
        <Button
          variant="ghost"
          size="icon"
          aria-label={t.swap}
          onClick={() => onChange({ ...pair, from: pair.to, to: pair.from })}
          className="justify-self-center sm:mt-1"
        >
          <ArrowLeftRightIcon className="max-sm:rotate-90" />
        </Button>
        {side("to")}
      </div>
      {line && <p className="text-muted-foreground tabular-nums">{line}</p>}
      <div className="flex flex-wrap gap-2">
        <LinkButton link={link} />
      </div>
      <p aria-live="polite" className="sr-only">
        {shown.from && shown.to ? `${shown.from} ${t.units[pair.from]} = ${shown.to} ${t.units[pair.to]}` : ""}
      </p>
    </div>
  );
}

export default function UnitConverter({ lang }: { lang: Lang }) {
  const t = useMessages().tools["unit-converter"].ui;
  const locale = useNumberLocale(lang);
  const [magnitude, setMagnitude] = useState<Magnitude>("length");
  const [pairs, setPairs] = useState<Partial<Record<Magnitude, Pair>>>({});
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues(magnitude, pairs[magnitude] ?? startingPair(magnitude)),
    defaults: linkValues("length", startingPair("length")),
    apply: (found) => {
      const next = found.kind ?? "length";
      setMagnitude(next);
      setPairs({ [next]: pairFrom(found, next) });
    },
  });

  return (
    <Tabs
      value={magnitude}
      onValueChange={(value) => setMagnitude(magnitudes.find((option) => option === value) ?? "length")}
    >
      <div className="-mx-5 overflow-x-auto pr-5 pb-1 pl-3.5 [scrollbar-width:none] sm:mx-0 sm:-ml-1.5 sm:px-0">
        <TabsList variant="line" aria-label={t.magnitude}>
          {magnitudes.map((value) => (
            <TabsTrigger key={value} value={value} className="px-2 text-[15px]">
              {t.magnitudes[value]}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {magnitudes.map((value) => (
        <TabsContent key={value} value={value} className="pt-4">
          <Converter
            lang={lang}
            locale={locale}
            magnitude={value}
            pair={pairs[value] ?? startingPair(value)}
            link={link}
            onChange={(pair) => setPairs((current) => ({ ...current, [value]: pair }))}
          />
        </TabsContent>
      ))}
    </Tabs>
  );
}
