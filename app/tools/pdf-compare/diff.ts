export type Op = { equal: boolean; a0: number; a1: number; b0: number; b1: number };

export type Move = { a0: number; a1: number; b0: number; b1: number };

const maxChain = 64;

export function matchKeys(a: Int32Array, b: Int32Array, alphabet: number, limit = 120_000_000) {
  const count = new Int32Array(alphabet);
  const stamp = new Int32Array(alphabet);
  const head = new Int32Array(alphabet);
  const next = new Int32Array(a.length);
  const runs: number[] = [];
  const stack: number[] = [0, a.length, 0, b.length];
  let generation = 0;
  let work = 0;
  let complete = true;
  while (stack.length > 0) {
    let b1 = stack.pop() ?? 0;
    let b0 = stack.pop() ?? 0;
    let a1 = stack.pop() ?? 0;
    let a0 = stack.pop() ?? 0;
    let prefix = 0;
    while (a0 + prefix < a1 && b0 + prefix < b1 && a[a0 + prefix] === b[b0 + prefix]) prefix++;
    if (prefix > 0) {
      runs.push(a0, b0, prefix);
      a0 += prefix;
      b0 += prefix;
    }
    let suffix = 0;
    while (a1 - suffix > a0 && b1 - suffix > b0 && a[a1 - 1 - suffix] === b[b1 - 1 - suffix]) suffix++;
    if (suffix > 0) {
      runs.push(a1 - suffix, b1 - suffix, suffix);
      a1 -= suffix;
      b1 -= suffix;
    }
    if (a0 >= a1 || b0 >= b1) continue;
    work += a1 - a0 + (b1 - b0);
    if (work > limit) {
      complete = false;
      continue;
    }
    generation++;
    for (let i = a1 - 1; i >= a0; i--) {
      const key = a[i];
      if (stamp[key] !== generation) {
        stamp[key] = generation;
        count[key] = 0;
        head[key] = -1;
      }
      count[key]++;
      next[i] = head[key];
      head[key] = i;
    }
    let bestA = -1;
    let bestB = -1;
    let bestLength = 0;
    let bestCount = maxChain + 1;
    let j = b0;
    while (j < b1) {
      const key = b[j];
      let jump = j + 1;
      if (stamp[key] === generation && count[key] <= bestCount) {
        let i = head[key];
        while (i !== -1) {
          let as = i;
          let bs = j;
          let ae = i + 1;
          let be = j + 1;
          let rarity = count[key];
          while (as > a0 && bs > b0 && a[as - 1] === b[bs - 1]) {
            as--;
            bs--;
            if (rarity > 1) rarity = Math.min(rarity, count[a[as]]);
          }
          while (ae < a1 && be < b1 && a[ae] === b[be]) {
            if (rarity > 1) rarity = Math.min(rarity, count[a[ae]]);
            ae++;
            be++;
          }
          work += ae - as;
          if (be > jump) jump = be;
          if (ae - as > bestLength || rarity < bestCount) {
            bestA = as;
            bestB = bs;
            bestLength = ae - as;
            bestCount = rarity;
          }
          let following = next[i];
          while (following !== -1 && following < ae) following = next[following];
          i = following;
        }
      }
      j = jump;
    }
    if (bestLength === 0) continue;
    runs.push(bestA, bestB, bestLength);
    stack.push(a0, bestA, b0, bestB);
    stack.push(bestA + bestLength, a1, bestB + bestLength, b1);
  }
  const order = Array.from({ length: runs.length / 3 }, (_, index) => index).sort((left, right) => runs[left * 3] - runs[right * 3]);
  return { runs: order.map((index) => [runs[index * 3], runs[index * 3 + 1], runs[index * 3 + 2]] as const), complete };
}

export function toOps(runs: readonly (readonly [number, number, number])[], n: number, m: number) {
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  const push = (op: Op) => {
    const last = ops.at(-1);
    if (last && last.equal === op.equal) {
      last.a1 = op.a1;
      last.b1 = op.b1;
    } else ops.push(op);
  };
  for (const [a, b, length] of runs) {
    if (length === 0) continue;
    if (a > i || b > j) push({ equal: false, a0: i, a1: a, b0: j, b1: b });
    push({ equal: true, a0: a, a1: a + length, b0: b, b1: b + length });
    i = a + length;
    j = b + length;
  }
  if (i < n || j < m) push({ equal: false, a0: i, a1: n, b0: j, b1: m });
  return ops;
}

export type Weights = { a: (from: number, to: number) => number; b: (from: number, to: number) => number };

export function absorb(input: Op[], weights: Weights, maxTokens = 5) {
  let ops = input.map((op) => ({ ...op }));
  let changed = true;
  while (changed) {
    changed = false;
    const out: Op[] = [];
    for (let index = 0; index < ops.length; index++) {
      const op = ops[index];
      const previous = out.at(-1);
      const following = ops[index + 1];
      if (op.equal && previous && !previous.equal && following && !following.equal && op.a1 - op.a0 <= maxTokens) {
        const size = weights.a(op.a0, op.a1);
        const before = Math.max(weights.a(previous.a0, previous.a1), weights.b(previous.b0, previous.b1));
        const after = Math.max(weights.a(following.a0, following.a1), weights.b(following.b0, following.b1));
        if (size <= before && size <= after) {
          previous.a1 = following.a1;
          previous.b1 = following.b1;
          index++;
          changed = true;
          continue;
        }
      }
      out.push({ ...op });
    }
    ops = out;
  }
  return ops;
}

function compact(ops: Op[]) {
  const merged: Op[] = [];
  for (const op of ops) {
    if (op.a0 === op.a1 && op.b0 === op.b1) continue;
    const last = merged.at(-1);
    if (last && last.equal === op.equal) {
      last.a1 = op.a1;
      last.b1 = op.b1;
    } else merged.push(op);
  }
  return merged;
}

export type Boundaries = { a: (token: number) => number; b: (token: number) => number };

export function slide(input: Op[], a: Int32Array, b: Int32Array, boundaries: Boundaries) {
  const ops = input.map((op) => ({ ...op }));
  for (let index = 1; index < ops.length - 1; index++) {
    const op = ops[index];
    const before = ops[index - 1];
    const after = ops[index + 1];
    const inB = op.a0 === op.a1;
    if (op.equal || !before.equal || !after.equal || (!inB && op.b0 !== op.b1)) continue;
    const keys = inB ? b : a;
    const score = inB ? boundaries.b : boundaries.a;
    const start = inB ? op.b0 : op.a0;
    const end = inB ? op.b1 : op.a1;
    const low = inB ? before.b0 : before.a0;
    const high = inB ? after.b1 : after.a1;
    let left = 0;
    while (start - left - 1 >= low && keys[start - left - 1] === keys[end - left - 1]) left++;
    let right = 0;
    while (end + right < high && keys[start + right] === keys[end + right]) right++;
    let best = 0;
    let bestScore = score(start) + score(end);
    for (let shift = -left; shift <= right; shift++) {
      const value = score(start + shift) + score(end + shift);
      if (value > bestScore) {
        best = shift;
        bestScore = value;
      }
    }
    if (best === 0) continue;
    op.a0 += best;
    op.a1 += best;
    op.b0 += best;
    op.b1 += best;
    before.a1 += best;
    before.b1 += best;
    after.a0 += best;
    after.b0 += best;
  }
  return compact(ops);
}

export type Edges = { forward: (op: Op) => boolean; backward: (op: Op) => boolean };

export function widen(input: Op[], edges: Edges) {
  const ops = input.map((op) => ({ ...op }));
  ops.forEach((op, index) => {
    if (op.equal || op.a0 === op.a1 || op.b0 === op.b1) return;
    const after = ops[index + 1];
    while (after?.equal && after.a0 < after.a1 && edges.forward(op)) {
      op.a1++;
      op.b1++;
      after.a0++;
      after.b0++;
    }
    const before = ops[index - 1];
    while (before?.equal && before.a0 < before.a1 && edges.backward(op)) {
      op.a0--;
      op.b0--;
      before.a1--;
      before.b1--;
    }
  });
  return compact(ops);
}

const shingle = 4;

function hashAt(keys: Int32Array, at: number) {
  let hash = 0;
  for (let offset = 0; offset < shingle; offset++) hash = (Math.imul(hash, 31) + keys[at + offset]) | 0;
  return hash;
}

type Candidate = { a: number; b: number; length: number };

export function findMoves(
  changes: Op[],
  a: Int32Array,
  b: Int32Array,
  words: { a: (from: number, to: number) => number; b: (from: number, to: number) => number },
  minWords = 6,
) {
  const owners = new Int32Array(b.length).fill(-1);
  const index = new Map<number, number[]>();
  changes.forEach((change, owner) => {
    for (let at = change.b0; at < change.b1; at++) owners[at] = owner;
    for (let at = change.b0; at + shingle <= change.b1; at++) {
      const hash = hashAt(b, at);
      const list = index.get(hash);
      if (!list) index.set(hash, [at]);
      else if (list.length < 16) list.push(at);
    }
  });
  const found: Candidate[] = [];
  changes.forEach((change, owner) => {
    const reach = new Map<number, number>();
    for (let at = change.a0; at + shingle <= change.a1; at++) {
      for (const start of index.get(hashAt(a, at)) ?? []) {
        const diagonal = at - start;
        if (owners[start] === owner || (reach.get(diagonal) ?? -1) > at) continue;
        const target = changes[owners[start]];
        let length = 0;
        while (at + length < change.a1 && start + length < target.b1 && a[at + length] === b[start + length]) length++;
        reach.set(diagonal, at + length);
        if (length >= shingle && words.a(at, at + length) >= minWords) found.push({ a: at, b: start, length });
      }
    }
  });
  found.sort((left, right) => right.length - left.length || left.a - right.a);
  const usedA = new Uint8Array(a.length);
  const usedB = new Uint8Array(b.length);
  const moves: Move[] = [];
  for (const candidate of found) {
    let free = true;
    for (let offset = 0; offset < candidate.length && free; offset++) {
      if (usedA[candidate.a + offset] || usedB[candidate.b + offset]) free = false;
    }
    if (!free) continue;
    usedA.fill(1, candidate.a, candidate.a + candidate.length);
    usedB.fill(1, candidate.b, candidate.b + candidate.length);
    moves.push({ a0: candidate.a, a1: candidate.a + candidate.length, b0: candidate.b, b1: candidate.b + candidate.length });
  }
  if (moves.length === 0) return { moves, changes };
  const rest: Op[] = [];
  for (const change of changes) {
    if (!usedA.subarray(change.a0, change.a1).includes(1) && !usedB.subarray(change.b0, change.b1).includes(1)) {
      rest.push(change);
      continue;
    }
    const left = freeRanges(usedA, change.a0, change.a1);
    const right = freeRanges(usedB, change.b0, change.b1);
    if (left.length === 1 && right.length === 1 && change.a0 < change.a1 && change.b0 < change.b1) {
      rest.push({ equal: false, a0: left[0][0], a1: left[0][1], b0: right[0][0], b1: right[0][1] });
      continue;
    }
    for (const [from, to] of left) rest.push({ equal: false, a0: from, a1: to, b0: change.b0, b1: change.b0 });
    for (const [from, to] of right) rest.push({ equal: false, a0: change.a1, a1: change.a1, b0: from, b1: to });
  }
  return { moves, changes: rest };
}

function freeRanges(used: Uint8Array, from: number, to: number) {
  const ranges: [number, number][] = [];
  let start = -1;
  for (let at = from; at < to; at++) {
    if (!used[at] && start < 0) start = at;
    if (used[at] && start >= 0) {
      ranges.push([start, at]);
      start = -1;
    }
  }
  if (start >= 0) ranges.push([start, to]);
  return ranges;
}
