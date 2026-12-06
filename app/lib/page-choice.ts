import { pagesIn, parseRanges, type Quick, quickPages, type RangeProblem, rangesOf, rangeText } from "./page-ranges";

export type RangeTexts = {
  label: string;
  empty: string;
  unreadable: (text: string) => string;
  missing: (page: number, total: number) => string;
  reversed: (from: number, to: number) => string;
};

export type PageChoice = { pages: number[]; problem: RangeProblem | null };

export type QuickRange = { label: string; text: string };

export function pageList(count: number) {
  return Array.from({ length: count }, (_, index) => index);
}

export function spanRange(from: number, to: number) {
  return rangeText([{ from, to }]);
}

export function wholeRange(count: number) {
  return spanRange(1, count);
}

export function quickRange(quick: Quick, count: number) {
  return rangeText(rangesOf(quickPages(quick, count)));
}

export function readRange(text: string, count: number): PageChoice {
  const parsed = parseRanges(text, count);
  if (!parsed.ok) return { pages: [], problem: parsed.problem };
  const pages = [...new Set(pagesIn(parsed.ranges))].sort((a, b) => a - b);
  return { pages: pages.map((page) => page - 1), problem: null };
}

export function startRange(planned: string | undefined, count: number) {
  return planned !== undefined && readRange(planned, count).problem === null ? planned : wholeRange(count);
}

export function isWrong(problem: RangeProblem | null) {
  return problem !== null && problem.kind !== "empty";
}

export function rangeMessage(texts: RangeTexts, problem: RangeProblem, count: number) {
  if (problem.kind === "empty") return texts.empty;
  if (problem.kind === "unreadable") return texts.unreadable(problem.text);
  if (problem.kind === "missing") return texts.missing(problem.page, count);
  return texts.reversed(problem.from, problem.to);
}
