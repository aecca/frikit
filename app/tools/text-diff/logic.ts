export type DiffMode = "words" | "lines";

export type PartType = "equal" | "removed" | "added";

export type DiffPart = { type: PartType; text: string };

export type Comparison = {
  mode: DiffMode;
  fallback: boolean;
  parts: DiffPart[];
  changes: number;
  added: number;
  removed: number;
};

export type DiffLimits = { maxWordTokens: number; wordBudget: number; lineBudget: number };

export const defaultLimits: DiffLimits = { maxWordTokens: 250_000, wordBudget: 3_000_000, lineBudget: 3_000_000 };

type Run = { type: PartType; count: number };
type Budget = { left: number };
type Task = { aLo: number; aHi: number; bLo: number; bHi: number } | { equal: number };

const tokenPattern = /\s+|\p{N}+(?:[.,:]\p{N}+)*|[\p{L}\p{M}\p{N}]+(?:[-'’][\p{L}\p{M}\p{N}]+)*|[^\s\p{L}\p{M}\p{N}]/gu;
const wordPattern = /\p{N}+(?:[.,:]\p{N}+)*|[\p{L}\p{M}\p{N}]+(?:[-'’][\p{L}\p{M}\p{N}]+)*/gu;

function prepare(text: string) {
  return text.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\n+$/, "");
}

export function wordTokens(text: string) {
  return text.match(tokenPattern) ?? [];
}

export function lineTokens(text: string) {
  return text === "" ? [] : text.split("\n").map((line) => `${line}\n`);
}

function encode(a: string[], b: string[]) {
  const ids = new Map<string, number>();
  const toIds = (tokens: string[]) =>
    Int32Array.from(tokens, (token) => {
      let id = ids.get(token);
      if (id === undefined) {
        id = ids.size;
        ids.set(token, id);
      }
      return id;
    });
  return [toIds(a), toIds(b)] as const;
}

function bisect(a: Int32Array, aLo: number, aHi: number, b: Int32Array, bLo: number, bHi: number, budget: Budget) {
  const n = aHi - aLo;
  const m = bHi - bLo;
  const maxD = Math.ceil((n + m) / 2);
  const offset = maxD + 1;
  const size = 2 * maxD + 3;
  const forward = new Int32Array(size).fill(-1);
  const backward = new Int32Array(size).fill(-1);
  forward[offset + 1] = 0;
  backward[offset + 1] = 0;
  const delta = n - m;
  const odd = delta % 2 !== 0;
  let forwardStart = 0;
  let forwardEnd = 0;
  let backwardStart = 0;
  let backwardEnd = 0;
  for (let d = 0; d < maxD; d++) {
    if (budget.left < 0) return null;
    for (let k = -d + forwardStart; k <= d - forwardEnd; k += 2) {
      const index = offset + k;
      let x =
        k === -d || (k !== d && forward[index - 1] < forward[index + 1]) ? forward[index + 1] : forward[index - 1] + 1;
      let y = x - k;
      const start = x;
      while (x < n && y < m && a[aLo + x] === b[bLo + y]) {
        x++;
        y++;
      }
      budget.left -= 1 + x - start;
      forward[index] = x;
      if (x > n) forwardEnd += 2;
      else if (y > m) forwardStart += 2;
      else if (odd) {
        const other = offset + delta - k;
        if (other >= 0 && other < size && backward[other] !== -1 && x >= n - backward[other]) return [x, y] as const;
      }
    }
    for (let k = -d + backwardStart; k <= d - backwardEnd; k += 2) {
      const index = offset + k;
      let x =
        k === -d || (k !== d && backward[index - 1] < backward[index + 1])
          ? backward[index + 1]
          : backward[index - 1] + 1;
      let y = x - k;
      const start = x;
      while (x < n && y < m && a[aHi - 1 - x] === b[bHi - 1 - y]) {
        x++;
        y++;
      }
      budget.left -= 1 + x - start;
      backward[index] = x;
      if (x > n) backwardEnd += 2;
      else if (y > m) backwardStart += 2;
      else if (!odd) {
        const other = offset + delta - k;
        if (other >= 0 && other < size && forward[other] !== -1 && forward[other] >= n - x) {
          return [forward[other], forward[other] - (other - offset)] as const;
        }
      }
    }
  }
  return null;
}

function diffIds(a: Int32Array, b: Int32Array, budget: Budget) {
  const runs: Run[] = [];
  let complete = true;
  const add = (type: PartType, count: number) => {
    if (count === 0) return;
    const last = runs[runs.length - 1];
    if (last && last.type === type) last.count += count;
    else runs.push({ type, count });
  };
  const tasks: Task[] = [{ aLo: 0, aHi: a.length, bLo: 0, bHi: b.length }];
  for (let task = tasks.pop(); task; task = tasks.pop()) {
    if ("equal" in task) {
      add("equal", task.equal);
      continue;
    }
    let { aLo, aHi, bLo, bHi } = task;
    while (aLo < aHi && bLo < bHi && a[aLo] === b[bLo]) {
      aLo++;
      bLo++;
    }
    add("equal", aLo - task.aLo);
    let suffix = 0;
    while (aHi > aLo && bHi > bLo && a[aHi - 1] === b[bHi - 1]) {
      aHi--;
      bHi--;
      suffix++;
    }
    const split = aLo < aHi && bLo < bHi ? bisect(a, aLo, aHi, b, bLo, bHi, budget) : null;
    const [x, y] = split ?? [0, 0];
    if (split && (x > 0 || y > 0) && (x < aHi - aLo || y < bHi - bLo)) {
      tasks.push({ equal: suffix });
      tasks.push({ aLo: aLo + x, aHi, bLo: bLo + y, bHi });
      tasks.push({ aLo, aHi: aLo + x, bLo, bHi: bLo + y });
      continue;
    }
    if (budget.left < 0) complete = false;
    add("removed", aHi - aLo);
    add("added", bHi - bLo);
    add("equal", suffix);
  }
  return { runs, complete };
}

export function diffTokens(a: string[], b: string[], budget: number) {
  const [aIds, bIds] = encode(a, b);
  const { runs, complete } = diffIds(aIds, bIds, { left: budget });
  let i = 0;
  let j = 0;
  const parts = runs.map(({ type, count }): DiffPart => {
    if (type === "added") {
      j += count;
      return { type, text: b.slice(j - count, j).join("") };
    }
    i += count;
    if (type === "equal") j += count;
    return { type, text: a.slice(i - count, i).join("") };
  });
  return { parts, complete };
}

function merge(parts: DiffPart[]) {
  const result: DiffPart[] = [];
  let removed = "";
  let added = "";
  const flush = () => {
    if (removed) result.push({ type: "removed", text: removed });
    if (added) result.push({ type: "added", text: added });
    removed = "";
    added = "";
  };
  for (const part of parts) {
    if (part.type === "removed") removed += part.text;
    else if (part.type === "added") added += part.text;
    else if (part.text) {
      flush();
      const last = result[result.length - 1];
      if (last && last.type === "equal") last.text += part.text;
      else result.push({ type: "equal", text: part.text });
    }
  }
  flush();
  return result;
}

function absorbShortEqualities(input: DiffPart[]) {
  const parts = input.map((part) => ({ ...part }));
  const equalities: number[] = [];
  let lastEquality = "";
  let changed = false;
  let addedBefore = 0;
  let removedBefore = 0;
  let addedAfter = 0;
  let removedAfter = 0;
  for (let pointer = 0; pointer < parts.length; pointer++) {
    const part = parts[pointer];
    if (part.type === "equal") {
      equalities.push(pointer);
      addedBefore = addedAfter;
      removedBefore = removedAfter;
      addedAfter = 0;
      removedAfter = 0;
      lastEquality = part.text;
      continue;
    }
    if (part.type === "added") addedAfter += part.text.length;
    else removedAfter += part.text.length;
    if (
      lastEquality &&
      lastEquality.length <= Math.max(addedBefore, removedBefore) &&
      lastEquality.length <= Math.max(addedAfter, removedAfter)
    ) {
      const at = equalities[equalities.length - 1];
      parts.splice(at, 1, { type: "removed", text: lastEquality }, { type: "added", text: lastEquality });
      equalities.pop();
      equalities.pop();
      pointer = equalities.length > 0 ? equalities[equalities.length - 1] : -1;
      addedBefore = 0;
      removedBefore = 0;
      addedAfter = 0;
      removedAfter = 0;
      lastEquality = "";
      changed = true;
    }
  }
  return changed ? merge(parts) : parts;
}

function summarize(mode: DiffMode, fallback: boolean, parts: DiffPart[]): Comparison {
  let changes = 0;
  let added = 0;
  let removed = 0;
  parts.forEach((part, index) => {
    if (part.type === "equal") return;
    if (index === 0 || parts[index - 1].type === "equal") changes++;
    const units = (mode === "words" ? part.text.match(wordPattern) : part.text.match(/\n/g))?.length ?? 0;
    if (part.type === "added") added += units;
    else removed += units;
  });
  return { mode, fallback, parts, changes, added, removed };
}

export function compareTexts(
  before: string,
  after: string,
  mode: DiffMode,
  limits: DiffLimits = defaultLimits,
): Comparison {
  const a = prepare(before);
  const b = prepare(after);
  if (mode === "words") {
    const aTokens = wordTokens(a);
    const bTokens = wordTokens(b);
    if (aTokens.length + bTokens.length <= limits.maxWordTokens) {
      const result = diffTokens(aTokens, bTokens, limits.wordBudget);
      if (result.complete) return summarize("words", false, absorbShortEqualities(merge(result.parts)));
    }
  }
  const result = diffTokens(lineTokens(a), lineTokens(b), limits.lineBudget);
  return summarize("lines", mode === "words", merge(result.parts));
}
