import { type PDFPage, rgb } from "pdf-lib";
import type { Bars } from "./code128";
import type { ModuleGrid } from "./qr";

const black = rgb(0, 0, 0);

function runsOf(grid: ModuleGrid, row: number) {
  const runs: [number, number][] = [];
  let column = 0;
  while (column < grid.columns) {
    if (!grid.dark(row, column)) {
      column += 1;
      continue;
    }
    let length = 1;
    while (column + length < grid.columns && grid.dark(row, column + length)) length += 1;
    runs.push([column, length]);
    column += length;
  }
  return runs;
}

function gridPath(grid: ModuleGrid) {
  let path = "";
  let row = 0;
  while (row < grid.rows) {
    const runs = runsOf(grid, row);
    const signature = runs.join(";");
    let height = 1;
    while (row + height < grid.rows && runsOf(grid, row + height).join(";") === signature) height += 1;
    for (const [column, length] of runs) path += `M${column} ${row}h${length}v${height}h-${length}z`;
    row += height;
  }
  return path;
}

export function drawGrid(page: PDFPage, grid: ModuleGrid, x: number, top: number, module: number) {
  const path = gridPath(grid);
  if (path) page.drawSvgPath(path, { x, y: top, scale: module, color: black, borderWidth: 0 });
}

export function drawBars(page: PDFPage, bars: Bars, x: number, top: number, module: number, height: number) {
  const tall = height / module;
  const path = bars.bars.map(([start, width]) => `M${start} 0h${width}v${tall}h-${width}z`).join("");
  page.drawSvgPath(path, { x, y: top, scale: module, color: black, borderWidth: 0 });
}
