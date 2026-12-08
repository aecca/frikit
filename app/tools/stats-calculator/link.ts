import { choice, type Field, type Fields, isPlainNumber, numberText, plainNumber, shownNumber } from "~/lib/link-state";
import { decimalOf } from "~/lib/numbers";
import { readPairs, readSeries } from "./logic";

export type Tab = "descriptive" | "regression";

export type LinkValues = { tab: Tab; data: string; pairs: string; x: string };

export const start: LinkValues = {
  tab: "descriptive",
  data: "14, 18, 19, 21, 21, 24, 26, 27, 29, 31, 35, 38, 42",
  pairs: "1, 2.8\n2, 4.9\n3, 7.2\n4, 8.9\n5, 11.4\n6, 13.1\n7, 15.2",
  x: "10",
};

const mostNumbers = 1000;

function written(values: number[]) {
  if (values.length > mostNumbers) return undefined;
  const texts = values.map(plainNumber);
  return texts.every((text) => text !== undefined) ? texts.join(",") : undefined;
}

function numbersOf(text: string) {
  const parts = text.split(",");
  return parts.length <= mostNumbers && parts.every(isPlainNumber) ? parts : null;
}

function separator(locale: string) {
  return decimalOf(locale) === "," ? "; " : ", ";
}

function same(found: number[], expected: string[]) {
  return found.length === expected.length && found.every((value, index) => value === Number(expected[index]));
}

const dataField: Field<string> = {
  write: (text, locale) => written(readSeries(text, locale).values),
  read: (text, locale) => {
    if (!text) return "";
    const numbers = numbersOf(text);
    if (!numbers) return undefined;
    const shown = numbers.map((number) => shownNumber(number, locale)).join(separator(locale));
    const series = readSeries(shown, locale);
    return series.invalid.length === 0 && same(series.values, numbers) ? shown : undefined;
  },
};

const pairsField: Field<string> = {
  write: (text, locale) => written(readPairs(text, locale).points.flatMap((point) => [point.x, point.y])),
  read: (text, locale) => {
    if (!text) return "";
    const numbers = numbersOf(text);
    if (!numbers || numbers.length % 2 !== 0) return undefined;
    const lines: string[] = [];
    for (let index = 0; index < numbers.length; index += 2) {
      lines.push([numbers[index], numbers[index + 1]].map((number) => shownNumber(number, locale)).join(separator(locale)));
    }
    const shown = lines.join("\n");
    const pairs = readPairs(shown, locale);
    const flat = pairs.points.flatMap((point) => [point.x, point.y]);
    return pairs.skipped.length === 0 && same(flat, numbers) ? shown : undefined;
  },
};

export const linkFields: Fields<LinkValues> = {
  tab: choice<Tab>(["descriptive", "regression"]),
  data: dataField,
  pairs: pairsField,
  x: numberText(),
};

export function linkValues(values: LinkValues): Partial<LinkValues> {
  return values.tab === "descriptive" ? { tab: values.tab, data: values.data } : { tab: values.tab, pairs: values.pairs, x: values.x };
}

export function valuesFrom(found: Partial<LinkValues>): LinkValues {
  return { ...start, ...found };
}
