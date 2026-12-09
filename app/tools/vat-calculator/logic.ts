import { currentValue, readData } from "~/lib/country-data";
import { parseNumber } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";

export const countries = [
  "ar",
  "bo",
  "cl",
  "co",
  "cr",
  "do",
  "ec",
  "es",
  "gt",
  "hn",
  "mx",
  "ni",
  "pa",
  "pe",
  "pt",
  "py",
  "sv",
  "uy",
  "ve",
] as const;

export type Country = (typeof countries)[number];

export type Region = Country | "other";

export type Mode = "add" | "remove";

export type Vat = { tax: string; rate: number; inPrice: boolean };

const files = import.meta.glob<unknown>("../../../data/*/vat.json", { eager: true, import: "default" });

export const vat = Object.fromEntries(
  countries.map((country) => [country, currentValue(readData(`${country}/vat.json`, files[`../../../data/${country}/vat.json`]).vat)]),
) as Record<Country, Vat>;

export type Breakdown = { subtotal: number; tax: number; total: number };

export const maxAmount = 1e12;

function roundHalf(value: number) {
  const rounded = Math.round(Number(Math.abs(value).toFixed(6)));
  return value < 0 ? -rounded : rounded;
}

export function toCents(value: number) {
  return roundHalf(value * 100);
}

export function validRate(rate: number) {
  return Number.isFinite(rate) && rate >= 0 && rate < 100;
}

export function calculateVat(cents: number, rate: number, mode: Mode, inPrice = false): Breakdown {
  if (mode === "add") {
    const total = inPrice ? roundHalf((cents * 100) / (100 - rate)) : cents + roundHalf((cents * rate) / 100);
    return { subtotal: cents, tax: total - cents, total };
  }
  const tax = inPrice ? roundHalf((cents * rate) / 100) : cents - roundHalf((cents * 100) / (100 + rate));
  return { subtotal: cents - tax, tax, total: cents };
}

export function rateOnSubtotal(rate: number) {
  return (rate / (100 - rate)) * 100;
}

export type Reading<T> = { kind: "empty" } | { kind: "invalid" } | { kind: "value"; value: T };

export function readAmount(text: string, locale: string): Reading<number> {
  if (!text.trim()) return { kind: "empty" };
  const value = parseNumber(text, locale);
  if (value === null || Math.abs(value) >= maxAmount) return { kind: "invalid" };
  return { kind: "value", value: toCents(value) };
}

export function readRate(text: string, locale: string): Reading<number> {
  const trimmed = text.trim().replace(/\s*%$/, "");
  if (!trimmed) return { kind: "empty" };
  const value = parseNumber(trimmed, locale);
  return value === null || !validRate(value) ? { kind: "invalid" } : { kind: "value", value };
}

const regions = new Map<string, Country>(countries.map((country) => [country.toUpperCase(), country]));

const fallbackCountries: Record<Lang, Country> = { es: "pe", pt: "pt", en: "pe" };

function regionOf(tag: string) {
  try {
    return new Intl.Locale(tag).region;
  } catch {
    return undefined;
  }
}

export function countryFromLanguages(languages: readonly string[], lang: Lang): Country {
  for (const tag of languages) {
    const country = regions.get(regionOf(tag) ?? "");
    if (country) return country;
  }
  return fallbackCountries[lang];
}
