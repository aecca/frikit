import type { PDFDocumentProxy } from "pdfjs-dist";

export type SourceItem = {
  text: string;
  x: number;
  y: number;
  cos: number;
  sin: number;
  size: number;
  ascent: number;
  width: number;
  eol: boolean;
  family: string;
};

export type SourcePage = { width: number; height: number; items: SourceItem[] };

type Viewport = { width: number; height: number; transform: number[] };

type RawItem = { str?: string; transform?: number[]; width?: number; height?: number; hasEOL?: boolean; fontName?: string };

type RawStyle = { fontFamily?: string; ascent?: number; descent?: number; vertical?: boolean };

function multiply(m: number[], n: number[]) {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

function ascentOf(style: RawStyle | undefined) {
  const ascent = style?.ascent ?? 0;
  const descent = style?.descent ?? 0;
  if (ascent > 0 && descent < 0) {
    const ratio = ascent / (ascent - descent);
    if (ratio >= 0.5 && ratio <= 0.95) return ratio;
  }
  return 0.8;
}

function placeItems(viewport: Viewport, items: readonly object[], styles: Record<string, RawStyle>): SourcePage {
  const placed: SourceItem[] = [];
  for (const item of items as RawItem[]) {
    if (typeof item.str !== "string" || !Array.isArray(item.transform)) continue;
    const style = item.fontName ? styles[item.fontName] : undefined;
    const m = multiply(viewport.transform, item.transform);
    const angle = Math.atan2(m[1], m[0]) + (style?.vertical ? Math.PI / 2 : 0);
    const size = Math.hypot(m[2], m[3]);
    if (!Number.isFinite(size) || !Number.isFinite(m[4]) || !Number.isFinite(m[5])) continue;
    placed.push({
      text: item.str,
      x: m[4],
      y: m[5],
      cos: Math.cos(angle),
      sin: Math.sin(angle),
      size,
      ascent: ascentOf(style),
      width: Math.abs((style?.vertical ? item.height : item.width) ?? 0),
      eol: item.hasEOL === true,
      family: style?.fontFamily || "sans-serif",
    });
  }
  return { width: viewport.width, height: viewport.height, items: placed };
}

export async function readPage(document: PDFDocumentProxy, index: number): Promise<SourcePage> {
  const page = await document.getPage(index + 1);
  try {
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    return placeItems(viewport, content.items, content.styles);
  } finally {
    page.cleanup();
  }
}
