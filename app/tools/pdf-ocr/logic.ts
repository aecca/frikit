import { degrees, rgb, StandardFonts } from "pdf-lib";
import type { OcrBox } from "~/lib/ocr/engine";
import { loadPdf, normalizeRotation, pageFrame, shownSize } from "~/lib/pdf-edit";

function safeWinAnsi(text: string) {
  return text
    .replace(/\u2014|\u2013/g, "-")
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

function visualToPdf(u: number, v: number, box: { x: number; y: number; width: number; height: number }, angle: number) {
  const norm = normalizeRotation(angle);
  if (norm === 90) return { x: box.x + (1 - v) * box.width, y: box.y + (1 - u) * box.height };
  if (norm === 180) return { x: box.x + (1 - u) * box.width, y: box.y + v * box.height };
  if (norm === 270) return { x: box.x + v * box.width, y: box.y + u * box.height };
  return { x: box.x + u * box.width, y: box.y + (1 - v) * box.height };
}

export async function embedOcrTextLayer(baseBytes: Uint8Array, pagesBoxes: OcrBox[][]): Promise<Uint8Array> {
  const doc = await loadPdf(baseBytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();

  for (let i = 0; i < pages.length; i += 1) {
    const boxes = pagesBoxes[i];
    if (!boxes || boxes.length === 0) continue;
    const page = pages[i];
    const { box, angle } = pageFrame(page);
    const normAngle = normalizeRotation(angle);
    const visual = shownSize(box, normAngle);

    for (const item of boxes) {
      const text = safeWinAnsi(item.text).trim();
      if (!text) continue;
      const boxHeightPt = Math.max(6, item.height * visual.height);
      const boxWidthPt = Math.max(8, item.width * visual.width);
      let fontSize = Math.min(48, Math.max(6, boxHeightPt * 0.82));
      const measured = font.widthOfTextAtSize(text, fontSize);
      if (measured > boxWidthPt * 1.05 && measured > 0) {
        fontSize = Math.max(5, fontSize * (boxWidthPt / measured));
      }
      const baselineV = Math.min(0.99, item.y + item.height * 0.85);
      const pt = visualToPdf(item.x, baselineV, box, normAngle);
      page.drawText(text, {
        x: pt.x,
        y: pt.y,
        size: fontSize,
        font,
        color: rgb(0, 0, 0),
        opacity: 0,
        rotate: degrees(normAngle),
      });
    }
  }

  return doc.save();
}

export function joinOcrPages(texts: string[], pageLabel: (index: number) => string) {
  return texts
    .map((text, index) => (texts.length > 1 ? `--- ${pageLabel(index + 1)} ---\n${text}` : text))
    .join("\n\n")
    .trim();
}
