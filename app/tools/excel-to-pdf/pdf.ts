import { clip, type Color, degrees, endPath, LineCapStyle, type PDFFont, type PDFImage, type PDFPage, popGraphicsState, pushGraphicsState, rectangle, rgb, setCharacterSqueeze, type StandardFonts } from "pdf-lib";
import { newPdf } from "~/lib/pdf-edit";
import type { BookImage } from "./book";
import { type Face, standardFont } from "./fonts";
import type { Box, Layout } from "./layout";

const colors = new Map<string, Color>();

function colorOf(hex: string) {
  let found = colors.get(hex);
  if (!found) {
    const value = Number.parseInt(hex.slice(1, 7), 16) || 0;
    found = rgb(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
    colors.set(hex, found);
  }
  return found;
}

function clipTo(page: PDFPage, box: Box, height: number) {
  page.pushOperators(rectangle(box.x, height - box.y - box.height, box.width, box.height), clip(), endPath());
}

export async function layoutPdf(layout: Layout, images: readonly BookImage[], step?: (done: number) => Promise<void> | void) {
  const pdf = await newPdf();
  const fonts = new Map<StandardFonts, PDFFont>();
  const pictures = new Map<number, PDFImage | null>();

  const fontOf = async (face: Face) => {
    const name = standardFont(face);
    let font = fonts.get(name);
    if (!font) {
      font = await pdf.embedFont(name);
      fonts.set(name, font);
    }
    return font;
  };

  const pictureOf = async (index: number) => {
    if (pictures.has(index)) return pictures.get(index) ?? null;
    const image = images[index];
    let embedded: PDFImage | null = null;
    try {
      if (image) embedded = image.type === "png" ? await pdf.embedPng(image.bytes) : await pdf.embedJpg(image.bytes);
    } catch {
      embedded = null;
    }
    pictures.set(index, embedded);
    return embedded;
  };

  for (let index = 0; index < layout.count; index += 1) {
    const page = layout.page(index);
    const target = pdf.addPage([page.width, page.height]);
    const flip = (y: number) => page.height - y;
    for (const mark of page.marks) {
      if (mark.kind === "fill") {
        target.drawRectangle({ x: mark.box.x, y: flip(mark.box.y + mark.box.height), width: mark.box.width, height: mark.box.height, color: colorOf(mark.color) });
      } else if (mark.kind === "line") {
        target.drawLine({
          start: { x: mark.x1, y: flip(mark.y1) },
          end: { x: mark.x2, y: flip(mark.y2) },
          thickness: mark.width,
          color: colorOf(mark.color),
          dashArray: mark.dash ? [...mark.dash] : undefined,
          lineCap: mark.dash ? LineCapStyle.Butt : LineCapStyle.Projecting,
        });
      } else if (mark.kind === "text") {
        const font = await fontOf(mark.face);
        const squeezed = Math.abs(mark.stretch - 1) > 0.001;
        const framed = mark.clip !== null || squeezed;
        if (framed) target.pushOperators(pushGraphicsState());
        if (mark.clip) clipTo(target, mark.clip, page.height);
        if (squeezed) target.pushOperators(setCharacterSqueeze(Math.round(mark.stretch * 10_000) / 100));
        target.drawText(mark.text, { x: mark.x, y: flip(mark.y), size: mark.size, font, color: colorOf(mark.color), rotate: mark.angle ? degrees(mark.angle) : undefined });
        if (framed) target.pushOperators(popGraphicsState());
      } else {
        const image = await pictureOf(mark.image);
        if (!image) continue;
        target.pushOperators(pushGraphicsState());
        clipTo(target, mark.clip, page.height);
        target.drawImage(image, { x: mark.box.x, y: flip(mark.box.y + mark.box.height), width: mark.box.width, height: mark.box.height });
        target.pushOperators(popGraphicsState());
      }
    }
    await step?.(index + 1);
  }
  return pdf.save();
}
