import { degrees } from "pdf-lib";
import type { Box, Point, Size } from "~/lib/geometry";
import { clamp } from "~/lib/math";
import { loadPdf, normalizeRotation, pageFrame, shownSize } from "~/lib/pdf-edit";

export type Placement = { x: number; y: number; width: number };
export type SignedSpot = { page: number; spot: Placement };
export type Placed = { id: string; page: number; spot: Placement };

export const smallestWidth = 0.08;
const startWidth = 0.3;
const sideMargin = 0.08;
const bottomMargin = 0.1;

export function heightRatio(signature: Size, page: Size) {
  return (signature.height / signature.width) * (page.width / page.height);
}

export function fitPlacement(placement: Placement, signature: Size, page: Size): Placement {
  const ratio = heightRatio(signature, page);
  const width = clamp(placement.width, Math.min(smallestWidth, 1 / ratio), Math.min(1, 1 / ratio));
  return { width, x: clamp(placement.x, 0, 1 - width), y: clamp(placement.y, 0, 1 - width * ratio) };
}

export function startPlacement(signature: Size, page: Size): Placement {
  const height = startWidth * heightRatio(signature, page);
  return fitPlacement({ width: startWidth, x: 1 - sideMargin - startWidth, y: 1 - bottomMargin - height }, signature, page);
}

export function resizePlacement(placement: Placement, width: number, signature: Size, page: Size) {
  return fitPlacement({ ...placement, width }, signature, page);
}

export function placeAt(center: Point, width: number, signature: Size, page: Size): Placement {
  const height = width * heightRatio(signature, page);
  return fitPlacement({ width, x: center.x - width / 2, y: center.y - height / 2 }, signature, page);
}

function overlaps(a: Placement, b: Placement, ratio: number) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.width * ratio && b.y < a.y + a.width * ratio;
}

export function freePlacement(taken: readonly Placement[], signature: Size, page: Size): Placement {
  const ratio = heightRatio(signature, page);
  let spot = startPlacement(signature, page);
  for (let tries = 0; tries < 8 && taken.some((other) => overlaps(other, spot, ratio)); tries += 1) {
    spot = fitPlacement({ ...spot, y: spot.y - spot.width * ratio * 1.25 }, signature, page);
  }
  return spot;
}

export function toUserSpace(box: Box, turn: number, point: Point): Point {
  if (turn === 90) return { x: box.x + box.width - point.y, y: box.y + point.x };
  if (turn === 180) return { x: box.x + box.width - point.x, y: box.y + box.height - point.y };
  if (turn === 270) return { x: box.x + point.y, y: box.y + box.height - point.x };
  return { x: box.x + point.x, y: box.y + point.y };
}

export async function signPdf(source: Uint8Array, placements: readonly SignedSpot[], png: Uint8Array) {
  const document = await loadPdf(source);
  const image = await document.embedPng(png);
  const pages = document.getPages();
  for (const { page: index, spot } of placements) {
    const page = pages[index];
    if (!page) continue;
    const { box, angle } = pageFrame(page);
    const turn = normalizeRotation(angle);
    const shown = shownSize(box, turn);
    const width = spot.width * shown.width;
    const height = (width * image.height) / image.width;
    const corner = toUserSpace(box, turn, { x: spot.x * shown.width, y: (1 - spot.y) * shown.height - height });
    page.drawImage(image, { x: corner.x, y: corner.y, width, height, rotate: degrees(turn) });
  }
  return document.save();
}
