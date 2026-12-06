import { degrees, rgb, StandardFonts } from "pdf-lib";
import type { Box, Size } from "~/lib/geometry";
import { loadPdf, normalizeRotation, pageFrame, shownSize, textWidth } from "~/lib/pdf-edit";

export type Place = "bottom" | "top";
export type Align = "left" | "center" | "right";

export type NumberOptions = {
  place: Place;
  align: Align;
  start: number;
  pages: readonly number[];
  label: (number: number, total: number) => string;
};

export const numberSize = 10;
export const numberHeight = 7.18;
export const numberGray = 0.3;

export function numbering(pages: readonly number[], start: number) {
  const order = new Map([...new Set(pages)].sort((a, b) => a - b).map((page, position) => [page, start + position]));
  return { order, count: order.size, last: start + order.size - 1 };
}

export function numberMargin(size: Size) {
  return Math.min(36, size.width / 10, size.height / 10);
}

export function numberAnchor(size: Size, place: Place, align: Align) {
  const margin = numberMargin(size);
  const x = align === "left" ? margin : align === "right" ? size.width - margin : size.width / 2;
  const y = place === "bottom" ? margin : size.height - margin - numberHeight;
  return { x, y };
}

export function placeNumber(box: Box, angle: number, width: number, place: Place, align: Align) {
  const turn = normalizeRotation(angle);
  const anchor = numberAnchor(shownSize(box, turn), place, align);
  const spot = { x: anchor.x - (align === "left" ? 0 : align === "right" ? width : width / 2), y: anchor.y };
  const { x, y, width: boxWidth, height } = box;
  if (turn === 90) return { x: x + boxWidth - spot.y, y: y + spot.x, rotation: 90 };
  if (turn === 180) return { x: x + boxWidth - spot.x, y: y + height - spot.y, rotation: 180 };
  if (turn === 270) return { x: x + spot.y, y: y + height - spot.x, rotation: 270 };
  return { x: x + spot.x, y: y + spot.y, rotation: 0 };
}

export async function addPageNumbers(source: Uint8Array, options: NumberOptions) {
  const document = await loadPdf(source);
  const font = await document.embedFont(StandardFonts.Helvetica);
  const pages = document.getPages();
  const plan = numbering(
    options.pages.filter((index) => index >= 0 && index < pages.length),
    options.start,
  );
  pages.forEach((page, index) => {
    const number = plan.order.get(index);
    if (number === undefined) return;
    const text = options.label(number, plan.last);
    const { box, angle } = pageFrame(page);
    const spot = placeNumber(box, angle, textWidth(font, text, numberSize), options.place, options.align);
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
