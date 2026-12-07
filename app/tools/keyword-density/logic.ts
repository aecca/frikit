import type { Lang } from "~/lib/paths";

export type Term = { term: string; count: number; percent: number };

export type Density = { words: number; unique: number; single: Term[]; pairs: Term[]; triples: Term[] };

export type KeywordStatus = "missing" | "low" | "good" | "high";

export type KeywordCheck = { count: number; percent: number; status: KeywordStatus };

export type Prepared = { segments: string[][]; words: number };

export const densityRange = { low: 0.5, high: 3 };

export const listSize = 20;

const wordPattern = /\p{N}+(?:[.,:]\p{N}+)*|[\p{L}\p{M}\p{N}]+(?:[-'’][\p{L}\p{M}\p{N}]+)*/gu;
const boundary = /[.,;:!?¡¿…()[\]{}"«»“”„\n\r—–\-/|•·]/;

const stopWords: Record<Lang, Set<string>> = {
  es: new Set(
    "a al algo algunas algunos ante antes aquí así cada como cómo con contra cual cuales cuando cuándo de del desde donde dónde durante e el él ella ellas ellos en entre era eran es esa esas ese eso esos esta está estaba estado están estar este esto estos fue fueron ha había han hasta hay la las le les lo los más mas me mi mis mucho muy nada ni no nos nosotros o os otra otras otro otros para pero poco por porque pueden puede que qué quien quién se sea ser si sí sin sino sobre son su sus también tan te tiene tienen todo todos tu tú tus u un una unas uno unos usted ustedes y ya yo".split(" "),
  ),
  pt: new Set(
    "a à ao aos as às até com como da das de dela dele deles do dos e é ela elas ele eles em entre era eram essa essas esse esses esta está estão este estes eu foi foram há isso isto já lhe lhes mais mas me mesmo meu meus minha minhas muito na nas não nem no nos nós num numa o os ou para pela pelas pelo pelos pode podem por porque qual quando que quem se sem ser seu seus sua suas são também te tem têm tu um uma umas uns você vocês".split(" "),
  ),
  en: new Set(
    "a about above after again against all also am an and any are aren't as at be because been before being below between both but by can can't could did didn't do does doesn't doing don't down during each few for from further had has have having he her here hers him his how i i'm if in into is isn't it it's its itself just me more most my no nor not now of off on once only or other our ours out over own same she should so some such than that that's the their theirs them then there there's these they they're this those through to too under until up very was wasn't we we're were what when where which while who whom why will with won't would you you're your yours".split(" "),
  ),
};

export function prepare(text: string, locale: string): Prepared {
  const segments: string[][] = [];
  let current: string[] = [];
  let last = 0;
  for (const match of text.matchAll(wordPattern)) {
    if (current.length > 0 && boundary.test(text.slice(last, match.index))) {
      segments.push(current);
      current = [];
    }
    current.push(match[0].toLocaleLowerCase(locale).replace(/’/g, "'"));
    last = match.index + match[0].length;
  }
  if (current.length > 0) segments.push(current);
  return { segments, words: segments.reduce((sum, words) => sum + words.length, 0) };
}

function countGrams(segments: string[][], size: number, skip: (gram: string[]) => boolean) {
  const counts = new Map<string, number>();
  for (const words of segments) {
    for (let index = 0; index + size <= words.length; index++) {
      const gram = words.slice(index, index + size);
      if (skip(gram)) continue;
      const key = gram.join(" ");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}

function top(counts: Map<string, number>, words: number, least: number): Term[] {
  return [...counts]
    .filter(([, count]) => count >= least)
    .sort((first, second) => second[1] - first[1] || first[0].localeCompare(second[0]))
    .slice(0, listSize)
    .map(([term, count]) => ({ term, count, percent: (count / words) * 100 }));
}

export function densityOf({ segments, words }: Prepared, ignore: Lang | null): Density {
  const common = ignore ? stopWords[ignore] : null;
  const skip = (gram: string[]) => common !== null && (common.has(gram[0]) || common.has(gram[gram.length - 1]));
  const all = countGrams(segments, 1, () => false);
  return {
    words,
    unique: all.size,
    single: top(common ? countGrams(segments, 1, skip) : all, words, 1),
    pairs: top(countGrams(segments, 2, skip), words, 2),
    triples: top(countGrams(segments, 3, skip), words, 2),
  };
}

function statusOf(count: number, percent: number): KeywordStatus {
  if (count === 0) return "missing";
  if (percent < densityRange.low) return "low";
  return percent > densityRange.high ? "high" : "good";
}

export function keywordIn({ segments, words }: Prepared, keyword: string, locale: string): KeywordCheck | null {
  const target = prepare(keyword, locale).segments.flat();
  if (target.length === 0) return null;
  let count = 0;
  for (const list of segments) {
    for (let index = 0; index + target.length <= list.length; index++) {
      if (target.every((word, offset) => list[index + offset] === word)) count++;
    }
  }
  const percent = words > 0 ? (count / words) * 100 : 0;
  return { count, percent, status: statusOf(count, percent) };
}
