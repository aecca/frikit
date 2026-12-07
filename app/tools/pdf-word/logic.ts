import { strFromU8, unzipSync } from "fflate";
import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";

export type DocBlock =
  | { kind: "heading"; level: 1 | 2; text: string }
  | { kind: "paragraph"; text: string; bold?: boolean }
  | { kind: "bullet"; text: string }
  | { kind: "table"; rows: string[][] }
  | { kind: "pageBreak" };

function decodeXml(value: string) {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function safeWinAnsi(text: string) {
  return text
    .replace(/\u2014|\u2013/g, "-")
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2022/g, "*")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

function extractParagraphText(pXml: string) {
  const parts: string[] = [];
  const tokenRe = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(pXml)) !== null) {
    if (match[1] !== undefined) parts.push(decodeXml(match[1]));
    else if (match[0].startsWith("<w:tab")) parts.push("  ");
    else if (match[0].startsWith("<w:br")) parts.push("\n");
  }
  return parts.join("").replace(/[ \t]+\n/g, "\n").trim();
}

export function parseDocx(bytes: Uint8Array): DocBlock[] {
  const entries = unzipSync(bytes);
  const docEntry = entries["word/document.xml"];
  if (!docEntry) throw new Error("Invalid DOCX archive");
  const xml = strFromU8(docEntry);
  const body = xml.match(/<w:body\b[^>]*>([\s\S]*?)<\/w:body>/)?.[1] ?? xml;

  const blocks: DocBlock[] = [];
  const topRe = /<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>|<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
  let match: RegExpExecArray | null;
  while ((match = topRe.exec(body)) !== null) {
    const chunk = match[0];
    if (chunk.startsWith("<w:tbl")) {
      const rows: string[][] = [];
      for (const tr of chunk.match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g) ?? []) {
        const cells: string[] = [];
        for (const tc of tr.match(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g) ?? []) {
          const text = (tc.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) ?? [])
            .map(extractParagraphText)
            .filter(Boolean)
            .join(" ");
          cells.push(text);
        }
        if (cells.some(Boolean)) rows.push(cells);
      }
      if (rows.length > 0) blocks.push({ kind: "table", rows });
      continue;
    }

    if (/<w:br\b[^>]*w:type="page"/.test(chunk)) {
      const text = extractParagraphText(chunk);
      if (text) blocks.push({ kind: "paragraph", text });
      blocks.push({ kind: "pageBreak" });
      continue;
    }

    const text = extractParagraphText(chunk);
    if (!text) continue;
    const styleVal = chunk.match(/<w:pStyle\b[^>]*w:val="([^"]+)"/)?.[1] ?? "";
    if (/^(?:Heading1|Title|T[ií]tulo1)$/i.test(styleVal)) {
      blocks.push({ kind: "heading", level: 1, text });
    } else if (/^(?:Heading[2-6]|Subtitle|T[ií]tulo[2-6])$/i.test(styleVal)) {
      blocks.push({ kind: "heading", level: 2, text });
    } else if (/<w:numPr\b/.test(chunk) || /^[•\-–]\s+/.test(text)) {
      blocks.push({ kind: "bullet", text: text.replace(/^[•\-–]\s+/, "") });
    } else {
      const bold = /<w:b(?:\s*\/>|\s+w:val="(?:1|true)")/.test(chunk) && text.length < 120;
      blocks.push({ kind: "paragraph", text, bold });
    }
  }
  return blocks;
}

function wrapLines(text: string, font: PDFFont, size: number, maxWidth: number) {
  const lines: string[] = [];
  for (const rawLine of safeWinAnsi(text).split(/\r?\n/)) {
    const words = rawLine.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export async function renderBlocksToPdf(blocks: DocBlock[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 52;
  const contentW = pageW - margin * 2;
  const ink = rgb(0.11, 0.12, 0.14);
  const border = rgb(0.84, 0.86, 0.89);
  const headerBg = rgb(0.95, 0.96, 0.97);

  let page = pdf.addPage([pageW, pageH]);
  let y = pageH - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = pdf.addPage([pageW, pageH]);
      y = pageH - margin;
    }
  };

  for (const block of blocks) {
    if (block.kind === "pageBreak") {
      page = pdf.addPage([pageW, pageH]);
      y = pageH - margin;
      continue;
    }
    if (block.kind === "heading") {
      const size = block.level === 1 ? 18 : 14;
      const lh = size * 1.35;
      const lines = wrapLines(block.text, bold, size, contentW);
      ensureSpace(lines.length * lh + 14);
      y -= block.level === 1 ? 8 : 6;
      for (const line of lines) {
        page.drawText(line, { x: margin, y, size, font: bold, color: ink });
        y -= lh;
      }
      y -= 4;
      continue;
    }
    if (block.kind === "bullet") {
      const size = 10.5;
      const lh = 15;
      const lines = wrapLines(block.text, regular, size, contentW - 18);
      ensureSpace(lines.length * lh + 4);
      lines.forEach((line, idx) => {
        if (idx === 0) page.drawText("*", { x: margin + 4, y, size, font: bold, color: ink });
        page.drawText(line, { x: margin + 16, y, size, font: regular, color: ink });
        y -= lh;
      });
      y -= 3;
      continue;
    }
    if (block.kind === "table") {
      const cols = Math.max(1, ...block.rows.map((r) => r.length));
      const colW = contentW / cols;
      block.rows.forEach((row, rIdx) => {
        const font = rIdx === 0 ? bold : regular;
        const wrappedCells = Array.from({ length: cols }, (_, c) => wrapLines(row[c] ?? "", font, 9.5, colW - 10));
        const maxLines = Math.max(1, ...wrappedCells.map((c) => c.length));
        const rowH = maxLines * 13 + 8;
        ensureSpace(rowH + 4);
        if (rIdx === 0) {
          page.drawRectangle({ x: margin, y: y - rowH + 10, width: contentW, height: rowH, color: headerBg });
        }
        wrappedCells.forEach((lines, cIdx) => {
          let cellY = y - 2;
          for (const line of lines) {
            page.drawText(line, { x: margin + cIdx * colW + 5, y: cellY, size: 9.5, font, color: ink });
            cellY -= 13;
          }
        });
        y -= rowH;
        page.drawLine({ start: { x: margin, y: y + 10 }, end: { x: pageW - margin, y: y + 10 }, thickness: 0.5, color: border });
      });
      y -= 8;
      continue;
    }
    const font = block.bold ? bold : regular;
    const size = 10.5;
    const lh = 15.5;
    const lines = wrapLines(block.text, font, size, contentW);
    for (const line of lines) {
      ensureSpace(lh + 2);
      if (line) page.drawText(line, { x: margin, y, size, font, color: ink });
      y -= lh;
    }
    y -= 6;
  }

  return pdf.save();
}
