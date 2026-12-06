import { formatNumber } from "~/lib/numbers";

export type Mode = "direct" | "inverse";

function operands(mode: Mode, a: number, b: number, c: number) {
  return mode === "direct" ? { first: b, second: c, divisor: a } : { first: a, second: b, divisor: c };
}

export function ruleOfThree(mode: Mode, a: number | null, b: number | null, c: number | null) {
  if (a === null || b === null || c === null) return null;
  const { first, second, divisor } = operands(mode, a, b, c);
  return divisor === 0 ? null : (first * second) / divisor;
}

export function working(mode: Mode, a: number, b: number, c: number, show: (value: number) => string) {
  const { first, second, divisor } = operands(mode, a, b, c);
  const factor = (value: number) => {
    const text = show(value);
    return text.startsWith("−") ? `(${text})` : text;
  };
  return `x = ${show(first)} × ${factor(second)} ÷ ${factor(divisor)}`;
}

export function resultDigits(value: number) {
  if (value === 0 || !Number.isFinite(value) || Math.abs(value) >= 1) return 2;
  return Math.min(20, 2 - Math.floor(Math.log10(Math.abs(value))));
}

export function showNumber(value: number, locale: string, digits: number) {
  const text = formatNumber(Math.abs(value), locale, digits);
  return value < 0 && /[1-9]/.test(text) ? `−${text}` : text;
}
