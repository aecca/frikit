import type { Chunk, Line, Page, Segment, Word } from "./page";
import { cellType, isBlank, isLabel, isSymbol, planColumn } from "./values";

export type Span = { x0: number; x1: number };

export type Grid = { page: number; top: number; bottom: number; columns: Span[]; header: string[] | null; rows: string[][]; ruled: boolean };

type Entry = { line: Line; cells: string[]; spread: string[]; words: Word[][]; band: number };

type Run = { start: number; end: number };

type Between = (upper: Entry, lower: Entry) => boolean;

type Starts = (entry: Entry, previous: Entry | undefined) => boolean;

const binWidth = 0.5;
const maxPending = 8;

function median(values: number[]) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function heightOf(lines: Line[]) {
  return median(lines.map((line) => line.bottom - line.top)) || 10;
}

function overlap(from: number, to: number, start: number, end: number) {
  return Math.max(0, Math.min(to, end) - Math.max(from, start));
}

function gapsOf(line: Line) {
  return line.chunks.slice(1).map((chunk, index) => ({ from: line.chunks[index].x1, to: chunk.x0 }));
}

function crosses(chunks: Chunk[], line: Line, tolerance: number) {
  return gapsOf(line).some((gap) => chunks.some((chunk) => chunk.x0 < gap.from - tolerance && chunk.x1 > gap.to + tolerance));
}

function aligned(a: Chunk, b: Chunk, tolerance: number) {
  return Math.abs(a.x0 - b.x0) <= tolerance || Math.abs(a.x1 - b.x1) <= tolerance || Math.abs(a.x0 + a.x1 - b.x0 - b.x1) / 2 <= tolerance;
}

function fits(line: Line, recent: Line[]) {
  const tolerance = Math.max(2, line.size * 0.25);
  if (recent.some((other) => crosses(line.chunks, other, tolerance) || crosses(other.chunks, line, tolerance))) return false;
  const matches = line.chunks.filter((chunk) => recent.some((other) => other.chunks.some((item) => aligned(chunk, item, tolerance)))).length;
  return matches >= Math.min(2, line.chunks.length);
}

function wide(line: Line, recent: Line[]) {
  const left = Math.min(...recent.map((other) => other.x0));
  const right = Math.max(...recent.map((other) => other.x1));
  if (line.x1 - line.x0 < (right - left) * 0.5) return false;
  const tolerance = Math.max(2, line.size * 0.25);
  const gaps = recent.flatMap(gapsOf).filter((gap) => line.chunks.some((chunk) => chunk.x0 < gap.from - tolerance && chunk.x1 > gap.to + tolerance));
  return new Set(gaps.map((gap) => Math.round(gap.from / 4))).size >= 2;
}

type Open = { start: number; end: number; multis: Line[]; heights: number[]; pending: number; misfit: number | null };

function labelLine(line: Line) {
  return line.chunks.every((chunk) => isLabel(chunk.words.map((word) => word.text).join(" ")));
}

function heading(line: Line, run: Open, gap: number) {
  return line.size >= median(run.multis.map((item) => item.size)) * 1.2 && gap >= median(run.heights) * 0.8;
}

function freshHeader(line: Line, run: Open) {
  const body = run.multis.slice(1);
  return body.length > 0 && line.bold && labelLine(line) && body.filter((item) => item.bold).length <= body.length / 2;
}

function runsOf(lines: Line[]) {
  const runs: Run[] = [];
  let run: Open | null = null;
  const close = (open: Open | null): null => {
    if (open && open.multis.length >= 2) runs.push({ start: open.start, end: open.end });
    return null;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const multi = line.chunks.length >= 2;
    if (run && line.top - lines[index - 1].bottom > Math.max(3 * median(run.heights), line.size * 2)) run = close(run);
    if (!run) {
      if (multi) run = { start: index, end: index, multis: [line], heights: [line.bottom - line.top], pending: 0, misfit: null };
      continue;
    }
    const recent = run.multis.slice(-3);
    if (!multi) {
      if (wide(line, recent) || heading(line, run, line.top - lines[index - 1].bottom)) {
        run = close(run);
        continue;
      }
      run.pending += 1;
      run.heights.push(line.bottom - line.top);
      if (run.pending > maxPending) run = close(run);
      continue;
    }
    if (freshHeader(line, run)) {
      run = close(run);
      index -= 1;
      continue;
    }
    if (fits(line, recent)) {
      run.multis.push(line);
      run.heights.push(line.bottom - line.top);
      run.end = index;
      run.pending = 0;
      run.misfit = null;
      continue;
    }
    if (run.misfit === null) {
      run.misfit = index;
      run.pending += 1;
      continue;
    }
    index = run.misfit - 1;
    run = close(run);
  }
  close(run);
  return runs;
}

function cutsOf(lines: Line[], vertical: Segment[]) {
  const words = lines.flatMap((line) => line.words);
  const left = Math.min(...words.map((word) => word.x0));
  const right = Math.max(...words.map((word) => word.x1));
  const top = Math.min(...lines.map((line) => line.top));
  const bottom = Math.max(...lines.map((line) => line.bottom));
  const size = median(words.map((word) => word.size)) || 10;
  const mono = words.filter((word) => word.mono).length > words.length / 2;
  const least = size * (mono ? 1 : 0.5);
  const bins = Math.max(1, Math.ceil((right - left) / binWidth));
  const cover = new Int32Array(bins);
  const mark = new Int32Array(bins).fill(-1);
  for (const [number, line] of lines.entries()) {
    for (const word of line.words) {
      const from = Math.max(0, Math.floor((word.x0 - left) / binWidth));
      const to = Math.min(bins - 1, Math.ceil((word.x1 - left) / binWidth) - 1);
      for (let bin = from; bin <= to; bin += 1) {
        if (mark[bin] === number) continue;
        mark[bin] = number;
        cover[bin] += 1;
      }
    }
  }
  const allowed = lines.length >= 5 ? Math.max(1, Math.floor(lines.length / 10)) : 0;
  const cuts: number[] = [];
  let bin = 0;
  while (bin < bins) {
    if (cover[bin] > allowed) {
      bin += 1;
      continue;
    }
    const start = bin;
    while (bin < bins && cover[bin] <= allowed) bin += 1;
    if (start === 0 || bin === bins) continue;
    const zeros: [number, number][] = [];
    for (let index = start; index < bin; ) {
      if (cover[index] !== 0) {
        index += 1;
        continue;
      }
      const from = index;
      while (index < bin && cover[index] === 0) index += 1;
      if ((index - from) * binWidth >= least) zeros.push([from, index]);
    }
    if (zeros.length > 0) {
      for (const [from, to] of zeros) cuts.push(left + ((from + to) / 2) * binWidth);
      continue;
    }
    if ((bin - start) * binWidth < least) continue;
    let lowest = Infinity;
    for (let index = start; index < bin; index += 1) lowest = Math.min(lowest, cover[index]);
    let best: [number, number] = [start, start];
    for (let index = start; index < bin; ) {
      if (cover[index] !== lowest) {
        index += 1;
        continue;
      }
      const from = index;
      while (index < bin && cover[index] === lowest) index += 1;
      if (index - from > best[1] - best[0]) best = [from, index];
    }
    cuts.push(left + ((best[0] + best[1]) / 2) * binWidth);
  }
  const forced = vertical.filter((rule) => rule.at > left && rule.at < right && overlap(rule.from, rule.to, top, bottom) >= (bottom - top) * 0.5).map((rule) => rule.at);
  return [...forced, ...cuts.filter((cut) => forced.every((rule) => Math.abs(rule - cut) > size))].sort((a, b) => a - b);
}

function columnOf(word: Word, cuts: number[]) {
  let best = 0;
  let most = -Infinity;
  for (let index = 0; index <= cuts.length; index += 1) {
    const from = index === 0 ? -Infinity : cuts[index - 1];
    const to = index === cuts.length ? Infinity : cuts[index];
    const shared = Math.min(word.x1, to) - Math.max(word.x0, from);
    if (shared > most) {
      most = shared;
      best = index;
    }
  }
  return best;
}

function attached(rows: string[][], symbol: number, amount: number) {
  if (amount < 0 || amount >= (rows[0]?.length ?? 0)) return false;
  const marks = rows.filter((row) => isSymbol(row[symbol]));
  const others = rows.filter((row) => !isBlank(row[symbol]) && !isSymbol(row[symbol]));
  return (
    marks.length >= 2 &&
    new Set(marks.map((row) => row[symbol].trim())).size === 1 &&
    marks.every((row) => cellType(row[amount]) === "amount") &&
    others.length <= 1 &&
    others.every((row) => isLabel(row[symbol]))
  );
}

function symbolCuts(cuts: number[], lines: Line[]) {
  const rows = lines.map((line) => {
    const parts: string[][] = Array.from({ length: cuts.length + 1 }, () => []);
    for (const word of line.words) parts[columnOf(word, cuts)].push(word.text);
    return parts.map((part) => part.join(" "));
  });
  const columns = rows[0]?.map((_, column) => column) ?? [];
  const forward = columns.map((column) => attached(rows, column, column + 1));
  const backward = columns.map((column) => attached(rows, column, column - 1));
  const leading = forward.some((value, column) => value && !backward[column]);
  const trailing = backward.some((value, column) => value && !forward[column]);
  if (leading && trailing) return cuts;
  if (trailing) return cuts.filter((_, index) => !backward[index + 1]);
  return cuts.filter((_, index) => !forward[index]);
}

function straddles(line: Line, cuts: number[]) {
  return line.words.some((word) =>
    cuts.some((cut) => word.x0 < cut - 1 && word.x1 > cut + 1 && Math.min(cut - word.x0, word.x1 - cut) > (word.x1 - word.x0) * 0.25),
  );
}

function textOf(words: Word[]) {
  return words.map((word) => word.text).join(" ");
}

function entryOf(line: Line, width: number, home: (word: Word) => number[], band = 0): Entry {
  const words: Word[][] = Array.from({ length: width }, () => []);
  const wide: Word[][] = Array.from({ length: width }, () => []);
  for (const word of line.words) {
    const columns = home(word);
    words[columns[0]].push(word);
    for (const column of columns) wide[column].push(word);
  }
  return { line, words, cells: words.map(textOf), spread: wide.map(textOf), band };
}

function ruled(line: Line) {
  return line.words.length > 0 && line.words.every((word) => /^[-_=–—]{3,}$/.test(word.text));
}

function marksOf(lines: Line[]): Segment[] {
  return lines.filter(ruled).map((line) => ({ at: (line.top + line.bottom) / 2, from: line.x0, to: line.x1 }));
}

function filled(entry: Entry) {
  return entry.cells.flatMap((cell, index) => (isBlank(cell) ? [] : [index]));
}

function titled(entry: Entry) {
  return filled(entry).length === 1 && entry.spread.every((text) => text !== "");
}

function tight(upper: Entry, lower: Entry) {
  return lower.line.top - upper.line.bottom <= (upper.line.bottom - upper.line.top) * 0.3;
}

function reaches(upper: Entry, lower: Entry[]) {
  return upper.spread.some((text, column) => text !== "" && isBlank(upper.cells[column]) && lower.some((entry) => !isBlank(entry.cells[column])));
}

function headLike(entry: Entry) {
  const cells = entry.cells.filter((cell) => !isBlank(cell));
  return cells.some(isLabel) && cells.every((cell) => isLabel(cell) || /^(?:19|20)\d{2}$/.test(cell.trim()));
}

function joined(parts: string[]) {
  let text = "";
  for (const part of parts) {
    const value = part.trim();
    if (!value) continue;
    if (!text) text = value;
    else if (/[\p{L}\d]-$/u.test(text)) text += value;
    else text = `${text} ${value}`;
  }
  return text;
}

function cellsOf(entries: Entry[], width: number) {
  return Array.from({ length: width }, (_, column) => joined(entries.map((entry) => entry.cells[column])));
}

function headerOf(entries: Entry[], width: number) {
  return Array.from({ length: width }, (_, column) => joined(entries.map((entry) => entry.spread[column])));
}

function typedColumns(cells: string[][], width: number) {
  return Array.from({ length: width }, (_, column) => planColumn(cells.map((row) => row[column] ?? ""), null, "en-US").kind);
}

function headerCount(entries: Entry[], width: number, between: Between) {
  const first = entries[0];
  if (!first || entries.length < 2 || !headLike(first)) return 0;
  const most = Math.min(3, entries.length - 1);
  let count = 1;
  while (count < most) {
    const previous = entries[count - 1];
    const entry = entries[count];
    if (!headLike(entry) || entry.line.bold !== first.line.bold) break;
    const rest = entries.slice(count + 1);
    const stacked = first.line.bold && rest.filter((item) => item.line.bold).length <= rest.length / 2;
    const below = [entry];
    for (const item of rest) {
      const last = below[below.length - 1];
      if (count + below.length >= most || between(last, item) || !headLike(item) || !tight(last, item)) break;
      below.push(item);
    }
    const grouped = entries.slice(0, count).some((upper) => reaches(upper, below));
    if (between(previous, entry) ? !(stacked || grouped) : !(tight(previous, entry) || grouped)) break;
    count += 1;
  }
  const head = entries.slice(0, count);
  if (new Set(head.flatMap(filled)).size < 2) return 0;
  const body = entries.slice(count);
  const bodyBold = body.filter((entry) => entry.line.bold).length > body.length / 2;
  if (head.every((entry) => entry.line.bold) && !bodyBold) return count;
  if (first.line.size > median(body.map((entry) => entry.line.size)) * 1.1) return count;
  const boundaries = body.slice(1).filter((entry, index) => between(body[index], entry)).length;
  if (between(head[count - 1], body[0]) && boundaries < (body.length - 1) * 0.5) return count;
  const kinds = typedColumns(
    body.map((entry) => entry.cells),
    width,
  );
  const named = headerOf(head, width);
  return kinds.some((kind, column) => kind !== "text" && named[column] !== "") ? count : 0;
}

function valueColumns(entries: Entry[], width: number) {
  return Array.from({ length: width }, (_, column) => {
    let values = 0;
    let total = 0;
    for (const entry of entries) {
      const type = cellType(entry.cells[column]);
      if (type === "blank") continue;
      total += 1;
      if (type !== "text") values += 1;
    }
    return total > 0 && values >= total * 0.5;
  });
}

function rowsOf(entries: Entry[], starts: Starts, between: Between, above: Entry | undefined) {
  const rows: { entries: Entry[]; opened: boolean }[] = [];
  for (const [index, entry] of entries.entries()) {
    const previous = entries[index - 1];
    const ruled = previous !== undefined && between(previous, entry);
    const opened = starts(entry, previous ?? above);
    if (index === 0 || ruled || opened) rows.push({ entries: [entry], opened });
    else rows.at(-1)?.entries.push(entry);
  }
  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index];
    const before = rows[index - 1];
    if (!row.opened || before.entries.length < 2 || between(before.entries.at(-1) as Entry, row.entries[0])) continue;
    const chain = [...before.entries, row.entries[0]];
    let split = chain.length - 2;
    let widest = -Infinity;
    for (let cut = 0; cut < chain.length - 1; cut += 1) {
      const gap = chain[cut + 1].line.top - chain[cut].line.bottom;
      if (gap >= widest) {
        widest = gap;
        split = cut;
      }
    }
    const moved = before.entries.splice(split + 1);
    row.entries.unshift(...moved);
  }
  const [lead, next] = rows;
  if (lead && next && !lead.opened && !between(lead.entries.at(-1) as Entry, next.entries[0])) {
    next.entries.unshift(...lead.entries);
    rows.shift();
  }
  return rows.map((row) => row.entries);
}

function sameRow(a: string[], b: string[]) {
  const normal = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();
  return a.length === b.length && a.every((cell, index) => normal(cell) === normal(b[index]));
}

function valid(header: string[] | null, rows: string[][], heights: number[], ruled: boolean) {
  const width = rows[0]?.length ?? 0;
  if (width < 2 || rows.length === 0) return false;
  const kinds = typedColumns(rows, width);
  const numeric = kinds.filter((kind) => kind === "number" || kind === "money").length;
  const full = rows.filter((row) => row.filter((cell) => !isBlank(cell)).length >= 2).length;
  if (ruled) return full >= 1 && rows.length + (header ? 1 : 0) >= 2;
  if (rows.length === 1) return header !== null && width >= 3 && numeric >= 2 && full === 1;
  if (full < 2 || Math.max(...heights) > 12) return false;
  const dense = kinds.some((kind, column) => kind !== "text" && rows.filter((row) => !isBlank(row[column])).length >= rows.length * 0.6);
  if (dense) return true;
  return width >= 3 && header !== null && heights.reduce((sum, value) => sum + value, 0) / heights.length <= 2.5;
}

function gridOf(page: Page, head: Entry[], header: string[] | null, groups: Entry[][], width: number, ruled: boolean, spans?: Span[]): Grid | null {
  if (groups.length === 0) return null;
  const entries = [...head, ...groups.flat()];
  const rows = groups.map((group) => cellsOf(group, width));
  const keep = Array.from({ length: width }, (_, column) => (header !== null && header[column] !== "") || rows.some((row) => row[column] !== ""));
  const pick = <T,>(list: T[]) => list.filter((_, column) => keep[column]);
  const named = header ? pick(header) : null;
  const picked = rows.map(pick);
  if (
    !valid(
      named,
      picked,
      groups.map((group) => group.length),
      ruled,
    )
  )
    return null;
  const columns = spans
    ? pick(spans)
    : pick(
        Array.from({ length: width }, (_, column) => {
          const words = entries.flatMap((entry) => entry.words[column]);
          return { x0: Math.min(...words.map((word) => word.x0)), x1: Math.max(...words.map((word) => word.x1)) };
        }),
      );
  const top = Math.min(...entries.map((entry) => entry.line.top));
  const bottom = Math.max(...entries.map((entry) => entry.line.bottom));
  return { page: page.index, top, bottom, columns, header: named, rows: picked, ruled };
}

function finish(page: Page, all: Entry[], width: number, between: Between, starts: Starts, ruled: boolean, spans?: Span[]) {
  const entries = all.filter((entry) => filled(entry).length > 0);
  while (entries.length > 0 && titled(entries[0])) entries.shift();
  if (entries.length === 0) return [];
  const head = headerCount(entries, width, between);
  const header = head > 0 ? headerOf(entries.slice(0, head), width) : null;
  const groups = rowsOf(entries.slice(head), starts, between, entries[head - 1]);
  const parts: { head: Entry[]; groups: Entry[][] }[] = [{ head: entries.slice(0, head), groups: [] }];
  for (const group of groups) {
    const current = parts[parts.length - 1];
    if (!header || !sameRow(cellsOf(group, width), header)) {
      current.groups.push(group);
      continue;
    }
    const heading = current.groups.at(-1);
    if (heading && current.groups.length > 1 && heading.length === 1 && filled(heading[0]).length === 1) current.groups.pop();
    if (current.groups.length > 0) parts.push({ head: group, groups: [] });
  }
  return parts.flatMap((part) => gridOf(page, part.head, header, part.groups, width, ruled, spans) ?? []);
}

function ruleBetween(horizontal: Segment[], upper: Line, lower: Line, left: number, right: number) {
  const limit = lower.top + (lower.bottom - lower.top) * 0.3;
  return horizontal.some((rule) => rule.at > upper.base && rule.at < limit && overlap(rule.from, rule.to, left, right) >= (right - left) * 0.5);
}

function streamGrid(page: Page, lines: Line[], run: Run, from: number, limit: number) {
  const core = lines.slice(run.start, run.end + 1);
  const cuts = symbolCuts(cutsOf(core, page.vertical), core);
  if (cuts.length === 0) return { grids: [], last: run.end };
  const width = cuts.length + 1;
  const left = Math.min(...core.map((line) => line.x0));
  const right = Math.max(...core.map((line) => line.x1));
  const home = (word: Word) => [columnOf(word, cuts)];
  const marks = [...page.horizontal, ...marksOf(lines.slice(Math.max(from, run.start - 1), limit))];
  const between: Between = (upper, lower) => ruleBetween(marks, upper.line, lower.line, left, right);
  const entries = core.map((line) => entryOf(line, width, home));
  const height = heightOf(core);
  const multis = core.filter((line) => line.chunks.length >= 2);
  const bold = multis.filter((line) => line.bold).length > multis.length / 2;
  const size = median(multis.map((line) => line.size));
  const values = valueColumns(entries.slice(headLike(entries[0]) ? 1 : 0), width);

  let last = run.end;
  for (let index = run.end + 1; index < limit; index += 1) {
    const line = lines[index];
    const entry = entryOf(line, width, home);
    const previous = entries.at(-1) as Entry;
    if (line.top - previous.line.bottom > height * 0.5 || between(previous, entry) || line.bold !== bold) break;
    if (Math.abs(line.size - size) > size * 0.1 || straddles(line, cuts) || filled(entry).some((column) => values[column])) break;
    entries.push(entry);
    last = index;
  }

  const above = lines[run.start - 1];
  if (!headLike(entries[0]) && run.start - 1 >= from && entries[0].line.top - above.bottom <= height * 1.5 && !straddles(above, cuts)) {
    const entry = entryOf(above, width, home);
    if (headLike(entry) && filled(entry).length >= 2) entries.unshift(entry);
  }

  const head = headLike(entries[0]) ? 1 : 0;
  const kinds = valueColumns(entries.slice(head), width);
  const anyValue = kinds.some(Boolean);
  const body = entries.filter((entry) => entry.line.chunks.length >= 2 || filled(entry).length >= 2);
  const bodyBold = body.filter((entry) => entry.line.bold).length > body.length / 2;
  const starts = (entry: Entry) => {
    const cells = filled(entry);
    if (cells.some((column) => kinds[column])) return true;
    if (!anyValue && cells.length >= 2) return true;
    return cells.length === 1 && entry.line.bold !== bodyBold;
  };
  return { grids: finish(page, entries, width, between, starts, false), last };
}

function cluster(values: number[], tolerance: number) {
  const sorted = [...values].sort((a, b) => a - b);
  const groups: number[][] = [];
  for (const value of sorted) {
    const last = groups.at(-1);
    if (last && value - (last.at(-1) as number) <= tolerance) last.push(value);
    else groups.push([value]);
  }
  return groups.map((group) => group.reduce((sum, value) => sum + value, 0) / group.length);
}

function touches(h: Segment, v: Segment, tolerance: number) {
  return v.at >= h.from - tolerance && v.at <= h.to + tolerance && h.at >= v.from - tolerance && h.at <= v.to + tolerance;
}

function componentsOf(horizontal: Segment[], vertical: Segment[]) {
  const all = [...horizontal.map((segment) => ({ segment, flat: true })), ...vertical.map((segment) => ({ segment, flat: false }))];
  const parent = all.map((_, index) => index);
  const find = (index: number): number => (parent[index] === index ? index : (parent[index] = find(parent[index])));
  for (let a = 0; a < horizontal.length; a += 1) {
    for (let b = horizontal.length; b < all.length; b += 1) {
      if (touches(all[a].segment, all[b].segment, 2)) parent[find(a)] = find(b);
    }
  }
  const groups = new Map<number, { horizontal: Segment[]; vertical: Segment[] }>();
  for (const [index, item] of all.entries()) {
    const root = find(index);
    const group = groups.get(root) ?? { horizontal: [], vertical: [] };
    (item.flat ? group.horizontal : group.vertical).push(item.segment);
    groups.set(root, group);
  }
  return [...groups.values()].filter((group) => group.horizontal.length > 0 && group.vertical.length > 0);
}

function covered(vertical: Segment[], x: number, from: number, to: number) {
  const parts = vertical.filter((rule) => Math.abs(rule.at - x) <= 2).map((rule) => [Math.max(rule.from, from), Math.min(rule.to, to)] as const);
  let total = 0;
  let reach = from;
  for (const [start, end] of [...parts].sort((a, b) => a[0] - b[0])) {
    if (end <= reach) continue;
    total += end - Math.max(start, reach);
    reach = end;
  }
  return total;
}

function latticeGrid(page: Page, lines: Line[], group: { horizontal: Segment[]; vertical: Segment[] }) {
  const left = Math.min(...group.horizontal.map((rule) => rule.from), ...group.vertical.map((rule) => rule.at));
  const right = Math.max(...group.horizontal.map((rule) => rule.to), ...group.vertical.map((rule) => rule.at));
  const top = Math.min(...group.vertical.map((rule) => rule.from), ...group.horizontal.map((rule) => rule.at));
  const bottom = Math.max(...group.vertical.map((rule) => rule.to), ...group.horizontal.map((rule) => rule.at));
  const xs = cluster([left, right, ...group.vertical.map((rule) => rule.at)], 2).filter(
    (x, index, list) => index === 0 || index === list.length - 1 || covered(group.vertical, x, top, bottom) >= (bottom - top) * 0.5,
  );
  const ys = cluster([top, bottom, ...group.horizontal.map((rule) => rule.at)], 2);
  if (xs.length < 3 || ys.length < 2 || right - left < 20 || bottom - top < 10) return null;
  const inside = lines.filter((line) => {
    const x = (line.x0 + line.x1) / 2;
    const y = (line.top + line.bottom) / 2;
    return x > left && x < right && y > top && y < bottom;
  });
  if (inside.length === 0) return null;
  const width = xs.length - 1;
  const slot = (edges: number[], value: number) => {
    const next = edges.findIndex((edge, index) => index > 0 && value < edge);
    return next < 0 ? edges.length - 2 : Math.max(0, next - 1);
  };
  const bandOf = (y: number) => slot(ys, y);
  const open = (edge: number, band: number) => {
    const from = ys[band];
    const to = ys[band + 1];
    return covered(group.vertical, xs[edge], from + (to - from) * 0.25, to - (to - from) * 0.25) < (to - from) * 0.25;
  };
  const spanOf = (column: number, band: number) => {
    let start = column;
    let end = column;
    while (start > 0 && open(start, band)) start -= 1;
    while (end < width - 1 && open(end + 1, band)) end += 1;
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  };
  const columnAt = (x: number) => slot(xs, x);
  const entries = inside.map((line) => {
    const band = bandOf((line.top + line.bottom) / 2);
    return entryOf(line, width, (word) => spanOf(columnAt((word.x0 + word.x1) / 2), band), band);
  });
  const full = (entry: Entry) => filled(entry).length >= Math.max(2, Math.ceil(width * 0.7));
  const split = new Set<number>();
  for (const band of new Set(entries.map((entry) => entry.band))) {
    if (entries.filter((entry) => entry.band === band && full(entry)).length >= 2) split.add(band);
  }
  const between: Between = (upper, lower) => upper.band !== lower.band;
  const starts: Starts = (entry, previous) => previous === undefined || previous.band !== entry.band || (split.has(entry.band) && full(entry));
  const spans = xs.slice(1).map((x, index) => ({ x0: xs[index], x1: x }));
  const grids = finish(page, entries, width, between, starts, true, spans);
  return grids.length > 0 ? { grids, inside } : null;
}

export function gridsOf(page: Page, lines: Line[]): Grid[] {
  const grids: Grid[] = [];
  const taken = new Set<Line>();
  for (const group of componentsOf(page.horizontal, page.vertical)) {
    const found = latticeGrid(page, lines, group);
    if (!found) continue;
    grids.push(...found.grids);
    for (const line of found.inside) taken.add(line);
  }
  const rest = lines.filter((line) => !taken.has(line));
  const runs = runsOf(rest);
  let from = 0;
  for (const [index, run] of runs.entries()) {
    const limit = runs[index + 1]?.start ?? rest.length;
    const found = streamGrid(page, rest, run, from, limit);
    if (found.grids.length > 0) {
      grids.push(...found.grids);
      from = found.last + 1;
    } else {
      from = run.end + 1;
    }
  }
  return grids.sort((a, b) => a.top - b.top);
}
