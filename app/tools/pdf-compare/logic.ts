import type { PDFDocumentProxy } from "pdfjs-dist";
import { compareTexts, type Comparison } from "~/lib/diff";

export type PdfTextItem = { str?: string; transform?: number[]; hasEOL?: boolean };

export type PageStatus = "same" | "changed" | "onlyLeft" | "onlyRight";

export type PageDiff = {
  index: number;
  status: PageStatus;
  leftText: string;
  rightText: string;
  comparison: Comparison;
};

export type PdfComparison = {
  pageCount: number;
  leftCount: number;
  rightCount: number;
  pages: PageDiff[];
  changedPages: number[];
  totalAdded: number;
  totalRemoved: number;
};

export function joinTextItems(items: PdfTextItem[]): string {
  const lines: string[] = [];
  let current = "";
  let lastY: number | null = null;

  for (const item of items) {
    const str = item.str ?? "";
    const y = Array.isArray(item.transform) && typeof item.transform[5] === "number" ? item.transform[5] : null;
    if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
      if (current.trim()) lines.push(current.trim());
      current = "";
    }
    if (str) {
      current += current && !current.endsWith(" ") && !str.startsWith(" ") ? ` ${str}` : str;
    }
    if (item.hasEOL) {
      if (current.trim()) lines.push(current.trim());
      current = "";
      lastY = null;
    } else if (y !== null) {
      lastY = y;
    }
  }
  if (current.trim()) lines.push(current.trim());
  return lines.join("\n").replace(/[ \t]{2,}/g, " ");
}

export async function extractDocumentPagesText(document: PDFDocumentProxy): Promise<string[]> {
  const results: string[] = [];
  for (let i = 1; i <= document.numPages; i += 1) {
    const page = await document.getPage(i);
    const content = await page.getTextContent();
    results.push(joinTextItems(content.items as PdfTextItem[]));
  }
  return results;
}

export function comparePdfPages(leftPages: string[], rightPages: string[]): PdfComparison {
  const leftCount = leftPages.length;
  const rightCount = rightPages.length;
  const pageCount = Math.max(leftCount, rightCount);
  const pages: PageDiff[] = [];
  const changedPages: number[] = [];
  let totalAdded = 0;
  let totalRemoved = 0;

  for (let index = 0; index < pageCount; index += 1) {
    const hasLeft = index < leftCount;
    const hasRight = index < rightCount;
    const leftText = hasLeft ? leftPages[index] : "";
    const rightText = hasRight ? rightPages[index] : "";
    const comparison = compareTexts(leftText, rightText, "words");
    let status: PageStatus;
    if (!hasLeft) status = "onlyRight";
    else if (!hasRight) status = "onlyLeft";
    else if (comparison.changes > 0) status = "changed";
    else status = "same";

    if (status !== "same") changedPages.push(index);
    totalAdded += comparison.added;
    totalRemoved += comparison.removed;
    pages.push({ index, status, leftText, rightText, comparison });
  }

  return { pageCount, leftCount, rightCount, pages, changedPages, totalAdded, totalRemoved };
}
