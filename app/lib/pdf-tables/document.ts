import type { Grid, Span } from "./detect";
import { type Line, lineText, type Page } from "./page";

type Stitched = { pages: number[]; header: string[] | null; rows: string[][]; columns: Span[] };

type Open = Stitched & { last: Grid };

const pageLabel = /^(?:(?:p[áa]g(?:ina)?|page|p)\.?\s*)?\d{1,4}(?:\s*(?:de|of|\/)\s*\d{1,4})?$/i;
const edgeShare = 0.15;
const looseLines = 4;

function shape(text: string) {
  return text.toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").trim();
}

function normal(text: string) {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

export function furnitureOf(pages: Page[]) {
  const found = new Set<Line>();
  const seen = new Map<string, { page: number; base: number }[]>();
  const edges = pages.map((page) =>
    page.lines.filter((line) => line.chunks.length <= 2 && (line.bottom < page.height * edgeShare || line.top > page.height * (1 - edgeShare))),
  );
  for (const [index, lines] of edges.entries()) {
    for (const line of lines) {
      const key = shape(lineText(line));
      const list = seen.get(key) ?? [];
      list.push({ page: index, base: line.base });
      seen.set(key, list);
    }
  }
  const need = Math.max(2, Math.ceil(pages.length * 0.3));
  for (const [index, lines] of edges.entries()) {
    for (const line of lines) {
      const text = lineText(line).replace(/^[-–—\s]+|[-–—\s]+$/g, "");
      if (pageLabel.test(text) && (!/^\d+$/.test(text) || Number(text) === index + 1)) {
        found.add(line);
        continue;
      }
      const matches = new Set((seen.get(shape(lineText(line))) ?? []).filter((item) => Math.abs(item.base - line.base) <= 3).map((item) => item.page));
      if (matches.size >= need) found.add(line);
    }
  }
  return found;
}

function sameCells(a: string[], b: string[]) {
  return a.length === b.length && a.every((cell, index) => normal(cell) === normal(b[index]));
}

function mapping(from: Span[], into: Span[], strict: boolean) {
  const result: number[] = [];
  for (const span of from) {
    let best = -1;
    let most = -Infinity;
    for (const [index, other] of into.entries()) {
      const shared = Math.min(span.x1, other.x1) - Math.max(span.x0, other.x0);
      if (shared > most) {
        most = shared;
        best = index;
      }
    }
    if (best < 0) return null;
    const narrow = Math.min(span.x1 - span.x0, into[best].x1 - into[best].x0);
    if (strict ? most < narrow * 0.5 : most < -8) return null;
    result.push(best);
  }
  return new Set(result).size === result.length ? result : null;
}

function placed(row: string[], map: number[], width: number) {
  const result = Array.from({ length: width }, () => "");
  for (const [index, cell] of row.entries()) result[map[index]] = cell;
  return result;
}

function linesAbove(lines: Line[], grid: Grid) {
  return lines.filter((line) => line.bottom <= grid.top + 1).length;
}

function linesBelow(lines: Line[], grid: Grid) {
  return lines.filter((line) => line.top >= grid.bottom - 1).length;
}

function join(table: Open, grid: Grid) {
  if (Math.abs(grid.columns.length - table.columns.length) > 1) return false;
  if (grid.header && !table.header) return false;
  const wider = grid.columns.length > table.columns.length;
  const strict = grid.columns.length !== table.columns.length;
  const map = wider ? mapping(table.columns, grid.columns, strict) : mapping(grid.columns, table.columns, strict);
  if (!map) return false;
  if (grid.header && table.header) {
    const ours = wider ? placed(table.header, map, grid.columns.length) : table.header;
    const theirs = wider ? grid.header : placed(grid.header, map, table.columns.length);
    if (!sameCells(ours, theirs)) return false;
  }
  if (wider) {
    const width = grid.columns.length;
    table.rows = table.rows.map((row) => placed(row, map, width));
    table.header = table.header ? placed(table.header, map, width) : null;
    table.columns = grid.columns;
    table.rows.push(...grid.rows);
  } else {
    table.rows.push(...grid.rows.map((row) => placed(row, map, table.columns.length)));
  }
  if (table.header) {
    const header = table.header;
    table.rows = table.rows.filter((row) => !sameCells(row, header));
  }
  table.pages.push(grid.page);
  table.last = grid;
  return true;
}

export function stitch(grids: Grid[][], lines: Line[][]): Stitched[] {
  const tables: Open[] = [];
  for (const [page, list] of grids.entries()) {
    for (const [index, grid] of list.entries()) {
      const previous = tables.at(-1);
      const continues =
        index === 0 &&
        previous !== undefined &&
        previous.last.page === page - 1 &&
        grids[page - 1].at(-1) === previous.last &&
        linesBelow(lines[page - 1], previous.last) <= looseLines &&
        linesAbove(lines[page], grid) <= looseLines;
      if (continues && join(previous, grid)) continue;
      tables.push({ pages: [page], header: grid.header, rows: grid.rows.map((row) => [...row]), columns: grid.columns, last: grid });
    }
  }
  return tables.map(({ pages, header, rows, columns }) => ({ pages, header, rows, columns }));
}
