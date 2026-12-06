import { baseName } from "~/lib/files";
import { copyPagesWithLinks, loadPdf, newPdf } from "~/lib/pdf-edit";

export type PageRange = { from: number; to: number };

export type RangeProblem =
  | { kind: "empty" }
  | { kind: "unreadable"; text: string }
  | { kind: "missing"; page: number }
  | { kind: "reversed"; from: number; to: number };

export type ParsedRanges = { ok: true; ranges: PageRange[] } | { ok: false; problem: RangeProblem };

export type SplitMode = "ranges" | "each";

export type NameWords = { page: string; pages: string; chosen: string };

function invalid(problem: RangeProblem): ParsedRanges {
  return { ok: false, problem };
}

export function parseRanges(text: string, pageCount: number): ParsedRanges {
  const parts = text
    .replace(/[‐-―−]/g, "-")
    .replace(/\s*-\s*/g, "-")
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (parts.length === 0) return invalid({ kind: "empty" });
  const ranges: PageRange[] = [];
  for (const part of parts) {
    const match = /^(\d*)(-?)(\d*)$/.exec(part);
    if (!match || (!match[1] && !match[3])) return invalid({ kind: "unreadable", text: part });
    const from = match[1] ? Number(match[1]) : 1;
    const to = !match[2] ? from : match[3] ? Number(match[3]) : pageCount;
    for (const page of [from, to]) {
      if (page < 1 || page > pageCount) return invalid({ kind: "missing", page });
    }
    if (from > to) return invalid({ kind: "reversed", from, to });
    ranges.push({ from, to });
  }
  return { ok: true, ranges };
}

export function splitPlan(mode: SplitMode, ranges: PageRange[], separate: boolean, pageCount: number): PageRange[][] {
  if (mode === "each") return Array.from({ length: pageCount }, (_, index) => [{ from: index + 1, to: index + 1 }]);
  if (ranges.length === 0) return [];
  return separate ? ranges.map((range) => [range]) : [ranges];
}

export function pagesIn(ranges: PageRange[]) {
  return ranges.flatMap(({ from, to }) => Array.from({ length: to - from + 1 }, (_, index) => from + index));
}

export function rangeText(ranges: PageRange[]) {
  return ranges.map(({ from, to }) => (from === to ? `${from}` : `${from}-${to}`)).join(", ");
}

export function rangesOf(pages: Iterable<number>): PageRange[] {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const ranges: PageRange[] = [];
  for (const page of sorted) {
    const last = ranges.at(-1);
    if (last && last.to === page - 1) last.to = page;
    else ranges.push({ from: page, to: page });
  }
  return ranges;
}

export type Quick = "all" | "none" | "odd" | "even";

export function quickPages(quick: Quick, pageCount: number) {
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);
  if (quick === "none") return [];
  if (quick === "all") return pages;
  return pages.filter((page) => page % 2 === (quick === "odd" ? 1 : 0));
}

export function partName(fileName: string, ranges: PageRange[], words: NameWords) {
  const pages = pagesIn(ranges);
  const text = rangeText(ranges);
  const label =
    pages.length === 1 ? `${words.page} ${pages[0]}` : text.length > 40 ? words.chosen : `${words.pages} ${text}`;
  return `${baseName(fileName)} (${label}).pdf`;
}

export async function splitPdf(source: Uint8Array, parts: PageRange[][]) {
  const document = await loadPdf(source);
  const results: Uint8Array[] = [];
  for (const ranges of parts) {
    const part = await newPdf();
    const pages = await copyPagesWithLinks(part, document, pagesIn(ranges).map((page) => page - 1));
    for (const page of pages) part.addPage(page);
    results.push(await part.save());
  }
  return results;
}
