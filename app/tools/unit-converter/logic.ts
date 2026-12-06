import { formatNumber } from "~/lib/numbers";

export const magnitudes = ["length", "weight", "temperature", "volume", "area", "speed"] as const;

export type Magnitude = (typeof magnitudes)[number];

type Scale = { magnitude: Magnitude; toBase: (value: number) => number; fromBase: (value: number) => number };

function linear(magnitude: Magnitude, factor: number): Scale {
  return { magnitude, toBase: (value) => value * factor, fromBase: (value) => value / factor };
}

export const units = {
  mm: linear("length", 0.001),
  cm: linear("length", 0.01),
  m: linear("length", 1),
  km: linear("length", 1000),
  in: linear("length", 0.0254),
  ft: linear("length", 0.3048),
  yd: linear("length", 0.9144),
  mi: linear("length", 1609.344),
  mg: linear("weight", 0.000001),
  g: linear("weight", 0.001),
  kg: linear("weight", 1),
  t: linear("weight", 1000),
  oz: linear("weight", 0.028349523125),
  lb: linear("weight", 0.45359237),
  c: { magnitude: "temperature", toBase: (value) => value, fromBase: (value) => value },
  f: { magnitude: "temperature", toBase: (value) => ((value - 32) * 5) / 9, fromBase: (value) => (value * 9) / 5 + 32 },
  k: { magnitude: "temperature", toBase: (value) => value - 273.15, fromBase: (value) => value + 273.15 },
  ml: linear("volume", 0.001),
  l: linear("volume", 1),
  m3: linear("volume", 1000),
  gal: linear("volume", 3.785411784),
  floz: linear("volume", 0.0295735295625),
  m2: linear("area", 1),
  km2: linear("area", 1000000),
  ha: linear("area", 10000),
  acre: linear("area", 4046.8564224),
  ft2: linear("area", 0.09290304),
  kmh: linear("speed", 1000 / 3600),
  ms: linear("speed", 1),
  mph: linear("speed", 0.44704),
  kn: linear("speed", 1852 / 3600),
} satisfies Record<string, Scale>;

export type Unit = keyof typeof units;

export type TemperatureUnit = "c" | "f" | "k";

export function isTemperature(unit: Unit): unit is TemperatureUnit {
  return unit === "c" || unit === "f" || unit === "k";
}

const allUnits = Object.keys(units).filter((unit): unit is Unit => unit in units);

export function unitsOf(magnitude: Magnitude) {
  return allUnits.filter((unit) => units[unit].magnitude === magnitude);
}

export const examples: Record<Magnitude, { from: Unit; to: Unit; value: number }> = {
  length: { from: "in", to: "cm", value: 12 },
  weight: { from: "lb", to: "kg", value: 10 },
  temperature: { from: "f", to: "c", value: 68 },
  volume: { from: "gal", to: "l", value: 5 },
  area: { from: "acre", to: "ha", value: 10 },
  speed: { from: "mph", to: "kmh", value: 60 },
};

export function convert(value: number, from: Unit, to: Unit) {
  const result = units[to].fromBase(units[from].toBase(value));
  return units[to].magnitude === "temperature" ? Number(result.toFixed(9)) || 0 : result;
}

function fractionDigits(value: number) {
  if (value === 0 || !Number.isFinite(value)) return 0;
  return Math.min(20, Math.max(0, 5 - Math.floor(Math.log10(Math.abs(value)))));
}

export function formatValue(value: number, locale: string) {
  const text = formatNumber(value, locale, fractionDigits(value));
  return /[1-9]/.test(text) ? text : "0";
}

export function temperatureFormula(from: TemperatureUnit, to: TemperatureUnit, kelvin: string) {
  if (from === to) return null;
  const celsius = { c: "°C", f: "(°F − 32) × 5 ÷ 9", k: `K − ${kelvin}` }[from];
  if (to === "c") return `°C = ${celsius}`;
  if (to === "k") return `K = ${celsius} + ${kelvin}`;
  return `°F = ${from === "k" ? `(${celsius})` : celsius} × 9 ÷ 5 + 32`;
}
