import { degrees, rgb, StandardFonts } from "pdf-lib";
import type { Box, Size } from "~/lib/geometry";
import { loadPdf, normalizeRotation, pageFrame, shownSize, textWidth } from "~/lib/pdf-edit";

export type Place = "bottom" | "top";
export type Align = "left" | "center" | "right";

export type NumberOptions = {
  place: Place;
  align: Align;
  start: number;
  skipFirst: boolean;
  label: (number: number, total: number) => string;
};

export const numberSize = 10;
export const numberGray = 0.3;

export function numbering(pageCount: number, start: number, skipFirst: boolean) {
  const first = skipFirst ? 1 : 0;
  const count = Math.max(0, pageCount - first);
  return { first, count, last: start + count - 1 };
}

export function numberMargin(size: Size) {
  return Math.min(36, size.width / 10, size.height / 10);
}

export function numberSpot(size: Size, label: Size, place: Place, align: Align) {
  const margin = numberMargin(size);
  const x =
    align === "left" ? margin : align === "right" ? size.width - margin - label.width : (size.width - label.width) / 2;
  const y = place === "bottom" ? margin : size.height - margin - label.height;
  return { x, y };
}

export function placeNumber(box: Box, angle: number, label: Size, place: Place, align: Align) {
  const turn = normalizeRotation(angle);
  const spot = numberSpot(shownSize(box, turn), label, place, align);
  const { x, y, width, height } = box;
  if (turn === 90) return { x: x + width - spot.y, y: y + spot.x, rotation: 90 };
  if (turn === 180) return { x: x + width - spot.x, y: y + height - spot.y, rotation: 180 };
  if (turn === 270) return { x: x + spot.y, y: y + height - spot.x, rotation: 270 };
  return { x: x + spot.x, y: y + spot.y, rotation: 0 };
}

export async function addPageNumbers(source: Uint8Array, options: NumberOptions) {
  const document = await loadPdf(source);
  const font = await document.embedFont(StandardFonts.Helvetica);
  const pages = document.getPages();
  const plan = numbering(pages.length, options.start, options.skipFirst);
  const height = font.heightAtSize(numberSize, { descender: false });
  pages.forEach((page, index) => {
    if (index < plan.first) return;
    const text = options.label(options.start + index - plan.first, plan.last);
    const { box, angle } = pageFrame(page);
    const label = { width: textWidth(font, text, numberSize), height };
    const spot = placeNumber(box, angle, label, options.place, options.align);
    page.drawText(text, {
      x: spot.x,
      y: spot.y,
      size: numberSize,
      font,
      color: rgb(numberGray, numberGray, numberGray),
      rotate: degrees(spot.rotation),
    });
  });
  return document.save();
}
