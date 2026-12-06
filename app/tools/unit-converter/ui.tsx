import { ArrowLeftRightIcon } from "lucide-react";
import { useState } from "react";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import {
  convert,
  examples,
  formatValue,
  isTemperature,
  type Magnitude,
  magnitudes,
  temperatureFormula,
  type TemperatureUnit,
  type Unit,
  unitsOf,
} from "./logic";

type Side = "from" | "to";

type Pair = { from: Unit; to: Unit; source: Side; text: string };

type Texts = {
  magnitude: string;
  magnitudes: Record<Magnitude, string>;
  unit: string;
  swap: string;
  units: Record<Unit, string>;
  one: Record<Exclude<Unit, TemperatureUnit>, string>;
};

const texts: Record<Lang, Texts> = {
  es: {
    magnitude: "Tipo de medida",
    magnitudes: {
      length: "Longitud",
      weight: "Peso",
      temperature: "Temperatura",
      volume: "Volumen",
      area: "Área",
      speed: "Velocidad",
    },
    unit: "Unidad",
    swap: "Intercambiar unidades",
    units: {
      mm: "Milímetros",
      cm: "Centímetros",
      m: "Metros",
      km: "Kilómetros",
      in: "Pulgadas",
      ft: "Pies",
      yd: "Yardas",
      mi: "Millas",
      mg: "Miligramos",
      g: "Gramos",
      kg: "Kilos",
      t: "Toneladas",
      oz: "Onzas",
      lb: "Libras",
      c: "Grados Celsius",
      f: "Grados Fahrenheit",
      k: "Kelvin",
      ml: "Mililitros",
      l: "Litros",
      m3: "Metros cúbicos",
      gal: "Galones (EE. UU.)",
      floz: "Onzas líquidas (EE. UU.)",
      m2: "Metros cuadrados",
      km2: "Kilómetros cuadrados",
      ha: "Hectáreas",
      acre: "Acres",
      ft2: "Pies cuadrados",
      kmh: "Kilómetros por hora",
      ms: "Metros por segundo",
      mph: "Millas por hora",
      kn: "Nudos",
    },
    one: {
      mm: "milímetro",
      cm: "centímetro",
      m: "metro",
      km: "kilómetro",
      in: "pulgada",
      ft: "pie",
      yd: "yarda",
      mi: "milla",
      mg: "miligramo",
      g: "gramo",
      kg: "kilo",
      t: "tonelada",
      oz: "onza",
      lb: "libra",
      ml: "mililitro",
      l: "litro",
      m3: "metro cúbico",
      gal: "galón (EE. UU.)",
      floz: "onza líquida (EE. UU.)",
      m2: "metro cuadrado",
      km2: "kilómetro cuadrado",
      ha: "hectárea",
      acre: "acre",
      ft2: "pie cuadrado",
      kmh: "kilómetro por hora",
      ms: "metro por segundo",
      mph: "milla por hora",
      kn: "nudo",
    },
  },
  pt: {
    magnitude: "Tipo de medida",
    magnitudes: {
      length: "Comprimento",
      weight: "Peso",
      temperature: "Temperatura",
      volume: "Volume",
      area: "Área",
      speed: "Velocidade",
    },
    unit: "Unidade",
    swap: "Trocar as unidades",
    units: {
      mm: "Milímetros",
      cm: "Centímetros",
      m: "Metros",
      km: "Quilômetros",
      in: "Polegadas",
      ft: "Pés",
      yd: "Jardas",
      mi: "Milhas",
      mg: "Miligramas",
      g: "Gramas",
      kg: "Quilos",
      t: "Toneladas",
      oz: "Onças",
      lb: "Libras",
      c: "Graus Celsius",
      f: "Graus Fahrenheit",
      k: "Kelvin",
      ml: "Mililitros",
      l: "Litros",
      m3: "Metros cúbicos",
      gal: "Galões (EUA)",
      floz: "Onças líquidas (EUA)",
      m2: "Metros quadrados",
      km2: "Quilômetros quadrados",
      ha: "Hectares",
      acre: "Acres",
      ft2: "Pés quadrados",
      kmh: "Quilômetros por hora",
      ms: "Metros por segundo",
      mph: "Milhas por hora",
      kn: "Nós",
    },
    one: {
      mm: "milímetro",
      cm: "centímetro",
      m: "metro",
      km: "quilômetro",
      in: "polegada",
      ft: "pé",
      yd: "jarda",
      mi: "milha",
      mg: "miligrama",
      g: "grama",
      kg: "quilo",
      t: "tonelada",
      oz: "onça",
      lb: "libra",
      ml: "mililitro",
      l: "litro",
      m3: "metro cúbico",
      gal: "galão (EUA)",
      floz: "onça líquida (EUA)",
      m2: "metro quadrado",
      km2: "quilômetro quadrado",
      ha: "hectare",
      acre: "acre",
      ft2: "pé quadrado",
      kmh: "quilômetro por hora",
      ms: "metro por segundo",
      mph: "milha por hora",
      kn: "nó",
    },
  },
  en: {
    magnitude: "Measurement",
    magnitudes: {
      length: "Length",
      weight: "Weight",
      temperature: "Temperature",
      volume: "Volume",
      area: "Area",
      speed: "Speed",
    },
    unit: "Unit",
    swap: "Swap units",
    units: {
      mm: "Millimeters",
      cm: "Centimeters",
      m: "Meters",
      km: "Kilometers",
      in: "Inches",
      ft: "Feet",
      yd: "Yards",
      mi: "Miles",
      mg: "Milligrams",
      g: "Grams",
      kg: "Kilograms",
      t: "Metric tons",
      oz: "Ounces",
      lb: "Pounds",
      c: "Celsius",
      f: "Fahrenheit",
      k: "Kelvin",
      ml: "Milliliters",
      l: "Liters",
      m3: "Cubic meters",
      gal: "Gallons (US)",
      floz: "Fluid ounces (US)",
      m2: "Square meters",
      km2: "Square kilometers",
      ha: "Hectares",
      acre: "Acres",
      ft2: "Square feet",
      kmh: "Kilometers per hour",
      ms: "Meters per second",
      mph: "Miles per hour",
      kn: "Knots",
    },
    one: {
      mm: "millimeter",
      cm: "centimeter",
      m: "meter",
      km: "kilometer",
      in: "inch",
      ft: "foot",
      yd: "yard",
      mi: "mile",
      mg: "milligram",
      g: "gram",
      kg: "kilogram",
      t: "metric ton",
      oz: "ounce",
      lb: "pound",
      ml: "milliliter",
      l: "liter",
      m3: "cubic meter",
      gal: "gallon (US)",
      floz: "fluid ounce (US)",
      m2: "square meter",
      km2: "square kilometer",
      ha: "hectare",
      acre: "acre",
      ft2: "square foot",
      kmh: "kilometer per hour",
      ms: "meter per second",
      mph: "mile per hour",
      kn: "knot",
    },
  },
};

function startingPair(magnitude: Magnitude): Pair {
  const { from, to, value } = examples[magnitude];
  return { from, to, source: "from", text: String(value) };
}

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
  onChange,
}: {
  lang: Lang;
  locale: string;
  magnitude: Magnitude;
  pair: Pair;
  onChange: (pair: Pair) => void;
}) {
  const t = texts[lang];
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
      <p aria-live="polite" className="sr-only">
        {shown.from && shown.to ? `${shown.from} ${t.units[pair.from]} = ${shown.to} ${t.units[pair.to]}` : ""}
      </p>
    </div>
  );
}

export default function UnitConverter({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const [magnitude, setMagnitude] = useState<Magnitude>("length");
  const [pairs, setPairs] = useState<Partial<Record<Magnitude, Pair>>>({});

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
            onChange={(pair) => setPairs((current) => ({ ...current, [value]: pair }))}
          />
        </TabsContent>
      ))}
    </Tabs>
  );
}
