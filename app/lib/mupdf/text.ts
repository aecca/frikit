import type * as mupdf from "mupdf";
import { withDocument } from "./document";

type Box = { x: number; y: number; w: number; h: number };
export type TextLine = { text: string; y: number; bbox: Box };
type TextBlock = { type: string; lines?: TextLine[] };

function sameRow(previous: TextLine, line: TextLine) {
  const height = Math.min(previous.bbox.h, line.bbox.h);
  return Math.abs(line.y - previous.y) <= height * 0.25 && line.bbox.x >= previous.bbox.x + previous.bbox.w - height * 0.5;
}

export function pageText(blocks: TextBlock[]) {
  let text = "";
  let previous: TextLine | undefined;
  let breaks = "";
  for (const block of blocks) {
    if (block.type !== "text" || !block.lines) continue;
    for (const line of block.lines) {
      const content = line.text.replace(/\s+$/, "");
      if (!content.trim()) continue;
      text += previous && sameRow(previous, line) ? " " : breaks;
      text += content;
      previous = line;
      breaks = "\n";
    }
    if (previous) breaks = "\n\n";
  }
  return text;
}

function readPage(document: mupdf.PDFDocument, index: number) {
  const page = document.loadPage(index);
  const list = page.toDisplayList(true);
  const structured = list.toStructuredText("");
  try {
    return pageText((JSON.parse(structured.asJSON()) as { blocks: TextBlock[] }).blocks);
  } finally {
    structured.destroy();
    list.destroy();
    page.destroy();
  }
}

export function extractText(data: Uint8Array) {
  return withDocument(data, undefined, (document) =>
    Array.from({ length: document.countPages() }, (_, index) => readPage(document, index)),
  );
}
