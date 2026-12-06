import { parseNumber } from "~/lib/numbers";

const places = [
  { value: 1000, numerals: ["", "M", "MM", "MMM"] },
  { value: 100, numerals: ["", "C", "CC", "CCC", "CD", "D", "DC", "DCC", "DCCC", "CM"] },
  { value: 10, numerals: ["", "X", "XX", "XXX", "XL", "L", "LX", "LXX", "LXXX", "XC"] },
  { value: 1, numerals: ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"] },
];

const symbols: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

const highest = 3999;

export type Part = { roman: string; value: number };

export type Problem = "range" | "decimals" | "letters" | "invalid";

type Reading =
  | { kind: "empty" }
  | { kind: "number" | "roman"; value: number; roman: string; parts: Part[] }
  | { kind: "fix"; written: string; roman: string }
  | { kind: "problem"; problem: Problem };

export function romanParts(value: number): Part[] {
  return places.flatMap((place) => {
    const digit = Math.floor(value / place.value) % 10;
    return digit === 0 ? [] : [{ roman: place.numerals[digit], value: digit * place.value }];
  });
}

export function toRoman(value: number) {
  return romanParts(value)
    .map((part) => part.roman)
    .join("");
}

function looseValue(roman: string) {
  const steps: number[] = [];
  for (let index = 0; index < roman.length; index++) {
    const current = symbols[roman[index]];
    const next = index + 1 < roman.length ? symbols[roman[index + 1]] : 0;
    if (next > current) {
      steps.push(next - current);
      index++;
    } else {
      steps.push(current);
    }
  }
  if (steps.some((step, index) => index > 0 && step > steps[index - 1])) return null;
  return steps.reduce((sum, step) => sum + step, 0);
}

export function readRoman(text: string, locale: string): Reading {
  const compact = text.replace(/\s+/g, "").replace(/−/g, "-");
  if (!compact) return { kind: "empty" };
  if (/^[-+]?[\d.,]+$/.test(compact)) {
    const value = parseNumber(compact, locale);
    if (value === null) return { kind: "problem", problem: "invalid" };
    if (!Number.isInteger(value)) return { kind: "problem", problem: "decimals" };
    if (value < 1 || value > highest) return { kind: "problem", problem: "range" };
    return { kind: "number", value, roman: toRoman(value), parts: romanParts(value) };
  }
  if (!/^[ivxlcdm]+$/i.test(compact)) return { kind: "problem", problem: "letters" };
  const written = compact.toUpperCase();
  const value = looseValue(written);
  if (value === null) return { kind: "problem", problem: "invalid" };
  if (value > highest) return { kind: "problem", problem: "range" };
  const roman = toRoman(value);
  if (roman !== written) return { kind: "fix", written, roman };
  return { kind: "roman", value, roman, parts: romanParts(value) };
}
