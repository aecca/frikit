import { baseName } from "~/lib/files";
import { mapLimit } from "~/lib/limit";
import { type PageRange, pagesIn, rangeText } from "~/lib/page-ranges";
import { copyPagesWithLinks, loadPdf, newPdf } from "~/lib/pdf-edit";

export type SplitMode = "ranges" | "each";

export type NameWords = { page: string; pages: string; chosen: string };

export function splitPlan(mode: SplitMode, ranges: PageRange[], separate: boolean, pageCount: number): PageRange[][] {
  if (mode === "each") return Array.from({ length: pageCount }, (_, index) => [{ from: index + 1, to: index + 1 }]);
  if (ranges.length === 0) return [];
  return separate ? ranges.map((range) => [range]) : [ranges];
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
  return mapLimit(parts, 1, async (ranges) => {
    const part = await newPdf();
    const pages = await copyPagesWithLinks(part, document, pagesIn(ranges).map((page) => page - 1));
    for (const page of pages) part.addPage(page);
    return part.save();
  });
}
