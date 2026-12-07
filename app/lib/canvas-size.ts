export const maxCanvasPixels = 16_777_216;
export const maxCanvasSide = 16_384;

export type CanvasFit = { width: number; height: number; scale: number; reduced: boolean };

export function fitCanvas(width: number, height: number): CanvasFit {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const scale = Math.min(1, Math.sqrt(maxCanvasPixels / (safeWidth * safeHeight)), maxCanvasSide / Math.max(safeWidth, safeHeight));
  if (scale >= 1) return { width: Math.round(safeWidth), height: Math.round(safeHeight), scale: 1, reduced: false };
  return {
    width: Math.max(1, Math.floor(safeWidth * scale)),
    height: Math.max(1, Math.floor(safeHeight * scale)),
    scale,
    reduced: true,
  };
}
