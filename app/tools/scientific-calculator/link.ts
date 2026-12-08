import { choice, type Field, type Fields } from "~/lib/link-state";
import { type AngleMode, calculate } from "~/lib/math-eval";
import { type Decimal, decimalOf } from "~/lib/numbers";

export type LinkValues = { calc: string; angle: AngleMode };

export const linkDefaults: LinkValues = { calc: "", angle: "deg" };

const longest = 300;

const plainSymbols: [shown: string, plain: string][] = [
  ["×", "*"],
  ["÷", "/"],
  ["−", "-"],
  ["π", "pi"],
];

export function plainExpression(shown: string, decimal: Decimal) {
  const marks = decimal === "," ? shown.replace(/,/g, ".").replace(/;/g, ",") : shown;
  return plainSymbols.reduce((text, [symbol, plain]) => text.replaceAll(symbol, plain), marks);
}

export function shownExpression(plain: string, decimal: Decimal) {
  const symbols = plainSymbols.reduce((text, [symbol, written]) => text.replaceAll(written, symbol), plain);
  return decimal === "," ? symbols.replace(/,/g, ";").replace(/\./g, ",") : symbols;
}

function readable(text: string) {
  return text.length <= longest && calculate(text).problem !== "syntax";
}

const expression: Field<string> = {
  write: (value, locale) => {
    if (!value.trim()) return "";
    const plain = plainExpression(value, decimalOf(locale));
    return readable(plain) ? plain : undefined;
  },
  read: (text, locale) => {
    if (!text) return "";
    return readable(text) ? shownExpression(text, decimalOf(locale)) : undefined;
  },
};

export const linkFields: Fields<LinkValues> = {
  calc: expression,
  angle: choice<AngleMode>(["deg", "rad"]),
};
