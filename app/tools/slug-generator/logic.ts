import type { Lang } from "~/lib/paths";

export type SlugOptions = { shortWords: Lang | null; maxLength: number | null };

export const lengthRange = { min: 1, max: 500 };

const letters: Record<string, string> = { ß: "ss", æ: "ae", œ: "oe", ø: "o", đ: "d", ð: "d", ł: "l", þ: "th", ı: "i" };

const shortWords: Record<Lang, Set<string>> = {
  es: new Set("a al con de del e el en la las lo los o para por sin u un una unas unos y".split(" ")),
  pt: new Set("a ao aos as com da das de do dos e em na nas no nos o os ou para pela pelas pelo pelos por um uma umas uns".split(" ")),
  en: new Set("a an and as at by for from in into of on or the to with".split(" ")),
};

function words(title: string) {
  return title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[ßæœøđðłþı]/g, (letter) => letters[letter])
    .replace(/['’‘`´]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function withoutShortWords(list: string[], lang: Lang | null) {
  if (!lang) return list;
  const kept = list.filter((word) => !shortWords[lang].has(word));
  return kept.length > 0 ? kept : list;
}

function shorten(slug: string, max: number | null) {
  if (max === null || slug.length <= max) return slug;
  const end = slug.slice(0, max + 1).lastIndexOf("-");
  return end > 0 ? slug.slice(0, end) : slug.slice(0, max);
}

export function slugify(title: string, options: SlugOptions) {
  return shorten(withoutShortWords(words(title), options.shortWords).join("-"), options.maxLength);
}

export function slugLines(text: string, options: SlugOptions) {
  const lines = text.split(/\r\n|\r|\n/);
  while (lines.length > 0 && lines.at(-1)?.trim() === "") lines.pop();
  return lines.map((line) => ({ title: line.trim(), slug: slugify(line, options) }));
}

export function isLength(value: number | null): value is number {
  return value !== null && Number.isInteger(value) && value >= lengthRange.min && value <= lengthRange.max;
}
