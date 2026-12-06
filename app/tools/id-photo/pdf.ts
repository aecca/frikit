import { grayscale } from "pdf-lib";
import { newPdf, pdfBlob } from "~/lib/pdf-edit";
import type { Box, Size } from "~/lib/geometry";
import { a4Grid, cutLine } from "./logic";

export async function sheetPdfBytes(photo: Uint8Array, size: Size) {
  const grid = a4Grid(size);
  const pdf = await newPdf();
  const page = pdf.addPage([grid.sheet.width, grid.sheet.height]);
  const image = await pdf.embedJpg(photo.slice());
  const fromBottom = (box: Box) => ({ ...box, y: grid.sheet.height - box.y - box.height });
  for (const line of grid.lines) page.drawRectangle({ ...fromBottom(line), color: grayscale(cutLine.gray) });
  for (const spot of grid.photos) page.drawImage(image, fromBottom(spot));
  return pdf.save();
}

export async function sheetPdf(photo: Uint8Array, size: Size) {
  return pdfBlob(await sheetPdfBytes(photo, size));
}
