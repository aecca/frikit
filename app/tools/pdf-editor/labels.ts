import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Box } from "~/lib/geometry";
import type { PdfFormField } from "./form";

export type Word = { text: string; x: number; y: number; width: number; height: number };

type Line = { words: Word[]; y: number; height: number };

const longest = 80;
const reach = 320;

function right(box: { x: number; width: number }) {
  return box.x + box.width;
}

function middle(word: Word) {
  return word.y + word.height * 0.3;
}

function capitalized(text: string) {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

export function tidyName(name: string) {
  const last = name.split(".").filter(Boolean).at(-1) ?? name;
  const words = last
    .replace(/\[\d+\]/g, "")
    .replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1 $2")
    .replace(/[_\-\s]+/g, " ")
    .trim();
  if (!words) return name;
  return capitalized(words.split(" ").map((word, index) => (index > 0 && /^\p{Lu}\p{Ll}/u.test(word) ? word.toLocaleLowerCase() : word)).join(" "));
}

function joined(words: Word[]) {
  let text = "";
  let previous: Word | undefined;
  for (const word of words) {
    const gap = previous ? word.x - right(previous) : 0;
    const spaced = text === "" || /\s$/.test(text) || /^\s/.test(word.text);
    text += !spaced && gap > word.height * 0.15 ? ` ${word.text}` : word.text;
    previous = word;
  }
  return text;
}

function cleaned(text: string) {
  const plain = text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s:*]+$/u, "")
    .trim();
  if (!/\p{L}/u.test(plain)) return undefined;
  if (plain.length <= longest) return plain;
  const cut = plain.slice(0, longest);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), longest / 2)).trim()}…`;
}

function cluster(words: Word[], fromRight: boolean) {
  const ordered = [...words].sort((a, b) => (fromRight ? right(b) - right(a) : a.x - b.x));
  const picked: Word[] = [];
  for (const word of ordered) {
    const last = picked.at(-1);
    const gap = last ? (fromRight ? last.x - right(word) : word.x - right(last)) : 0;
    if (last && gap > Math.max(word.height, last.height) * 2) break;
    picked.push(word);
  }
  return picked.sort((a, b) => a.x - b.x);
}

function blocked(others: Box[], from: number, to: number, row: (box: Box) => boolean) {
  return others.some((box) => row(box) && box.x < to && right(box) > from);
}

function onRow(box: Box) {
  return (word: Word) => middle(word) >= box.y - word.height * 0.25 && middle(word) <= box.y + box.height + word.height * 0.25;
}

function sharesRow(box: Box) {
  return (other: Box) => other.y < box.y + box.height && other.y + other.height > box.y;
}

function leftOf(box: Box, words: Word[], others: Box[]) {
  const candidates = words.filter((word) => onRow(box)(word) && right(word) <= box.x + 2 && box.x - right(word) <= reach);
  const picked = cluster(candidates, true);
  const first = picked[0];
  if (!first || blocked(others, right(picked.at(-1) ?? first), box.x, sharesRow(box))) return undefined;
  return cleaned(joined(picked));
}

function rightOf(box: Box, words: Word[], others: Box[]) {
  const candidates = words.filter((word) => onRow(box)(word) && word.x >= right(box) - 2 && word.x - right(box) <= reach);
  const picked = cluster(candidates, false);
  const first = picked[0];
  if (!first || blocked(others, right(box), first.x, sharesRow(box))) return undefined;
  return cleaned(joined(picked));
}

function lines(words: Word[]) {
  const result: Line[] = [];
  for (const word of [...words].sort((a, b) => b.y - a.y)) {
    const line = result.find((item) => Math.abs(item.y - word.y) <= Math.min(item.height, word.height) * 0.3);
    if (line) line.words.push(word);
    else result.push({ words: [word], y: word.y, height: word.height });
  }
  return result;
}

function above(box: Box, words: Word[], others: Box[]) {
  const top = box.y + box.height;
  const near = words.filter((word) => word.y >= top - word.height * 0.2 && word.x < right(box) && right(word) > box.x - 4);
  const line = lines(near)
    .filter((item) => item.y - top <= Math.max(item.height, 10) * 2.2)
    .sort((a, b) => a.y - b.y)[0];
  if (!line) return undefined;
  const between = others.some((other) => other.y >= top - 1 && other.y < line.y && other.x < right(box) && right(other) > box.x);
  if (between) return undefined;
  return cleaned(joined(line.words.sort((a, b) => a.x - b.x)));
}

export function nearbyLabel(box: Box, kind: PdfFormField["kind"], words: Word[], others: Box[]) {
  if (kind === "checkbox") return rightOf(box, words, others) ?? leftOf(box, words, others) ?? above(box, words, others);
  return leftOf(box, words, others) ?? above(box, words, others);
}

export async function pageWords(document: PDFDocumentProxy, index: number): Promise<Word[]> {
  const page = await document.getPage(index + 1);
  const content = await page.getTextContent();
  const words: Word[] = [];
  for (const item of content.items) {
    if (!("str" in item) || !item.str.trim()) continue;
    const [a, b, c, d, x, y] = item.transform;
    if (Math.abs(b) > 0.01 || Math.abs(c) > 0.01 || a <= 0 || d <= 0) continue;
    words.push({ text: item.str, x, y, width: item.width, height: item.height || d });
  }
  return words;
}

function numbered(fields: PdfFormField[]) {
  const seen = new Map<string, number>();
  return fields.map((field) => {
    const count = (seen.get(field.label) ?? 0) + 1;
    seen.set(field.label, count);
    return count === 1 ? field : { ...field, label: `${field.label} ${count}` };
  });
}

export async function labelFields(fields: PdfFormField[], wordsOf: (page: number) => Promise<Word[]>) {
  const pages = new Map<number, Promise<Word[]>>();
  const read = (page: number) => {
    const found = pages.get(page) ?? wordsOf(page).catch(() => []);
    pages.set(page, found);
    return found;
  };
  const labelled = await Promise.all(
    fields.map(async (field) => {
      const place = field.place;
      if (field.labelled || !place) return field;
      const others = fields.flatMap((other) => (other !== field && other.place?.page === place.page ? [other.place.rect] : []));
      const label = nearbyLabel(place.rect, field.kind, await read(place.page), others);
      return label ? { ...field, label } : field;
    }),
  );
  return numbered(labelled);
}
