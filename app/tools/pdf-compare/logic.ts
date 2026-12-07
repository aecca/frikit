import { absorb, findMoves, matchKeys, type Op, slide, toOps, widen } from "./diff";
import type { SourcePage } from "./extract";
import { type Box, countWords, estimateWidth, type Geometry, geometry, layoutPair, type Measure, type Stream, textOf } from "./layout";

export type ChangeKind = "insert" | "delete" | "replace" | "move";

export type Change = {
  kind: ChangeKind;
  furniture: boolean;
  removed: string;
  added: string;
  before: string;
  after: string;
  removedWords: number;
  addedWords: number;
  left: Box[];
  right: Box[];
};

export type Side = { pages: number; textless: number[]; words: number; repeated: boolean };

export type Comparison = { changes: Change[]; left: Side; right: Side; anchors: number[]; rough: boolean };

const longest = 400;
const around = 48;
const sampleEvery = 16;

function clipped(text: string, limit: number, fromEnd = false) {
  const flat = text.replace(/\s+/g, " ");
  if (flat.length <= limit) return flat;
  return fromEnd ? `…${flat.slice(flat.length - limit + 1)}` : `${flat.slice(0, limit - 1)}…`;
}

function weight(stream: Stream) {
  return (from: number, to: number) => (to > from ? stream.ends[to - 1] - stream.starts[from] : 0);
}

const closers: Record<string, string> = { ")": "(", "]": "[", "}": "{", '"': '"', "'": "'" };
const openers: Record<string, string> = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'" };

function gluedToPrevious(stream: Stream, token: number) {
  return token > 0 && token < stream.keys.length && stream.starts[token] === stream.ends[token - 1];
}

function gluedToNext(stream: Stream, token: number) {
  return token >= 0 && token + 1 < stream.keys.length && stream.ends[token] === stream.starts[token + 1];
}

function unpaired(stream: Stream, from: number, to: number, open: string, close: string) {
  let depth = 0;
  for (let token = from; token < to; token++) {
    const key = stream.keys[token];
    if (open === close && key === open) depth = depth === 0 ? 1 : 0;
    else if (key === open) depth++;
    else if (key === close) depth = Math.max(0, depth - 1);
  }
  return depth > 0;
}

function unopened(stream: Stream, from: number, to: number, open: string, close: string) {
  let depth = 0;
  for (let token = to - 1; token >= from; token--) {
    const key = stream.keys[token];
    if (open === close && key === close) depth = depth === 0 ? 1 : 0;
    else if (key === close) depth++;
    else if (key === open) depth = Math.max(0, depth - 1);
  }
  return depth > 0;
}

function closesChange({ a, b }: { a: Stream; b: Stream }, op: Op) {
  const opener = closers[a.keys[op.a1]];
  if (opener === undefined || !gluedToPrevious(a, op.a1) || !gluedToPrevious(b, op.b1)) return false;
  return unpaired(a, op.a0, op.a1, opener, a.keys[op.a1]) || unpaired(b, op.b0, op.b1, opener, a.keys[op.a1]);
}

function opensChange({ a, b }: { a: Stream; b: Stream }, op: Op) {
  const closer = openers[a.keys[op.a0 - 1]];
  if (closer === undefined || !gluedToNext(a, op.a0 - 1) || !gluedToNext(b, op.b0 - 1)) return false;
  return unopened(a, op.a0, op.a1, a.keys[op.a0 - 1], closer) || unopened(b, op.b0, op.b1, a.keys[op.a0 - 1], closer);
}

function contextBefore(stream: Stream, at: number) {
  if (at <= 0) return "";
  const end = at < stream.keys.length ? stream.starts[at] : stream.ends[at - 1];
  let start = Math.max(0, end - around);
  if (start > 0) {
    const space = stream.text.slice(start, end).search(/\s/);
    if (space >= 0 && start + space < end - 1) start += space + 1;
  }
  const text = stream.text.slice(start, end).replace(/\s+/g, " ");
  return start > 0 ? `…${text}` : text;
}

function contextAfter(stream: Stream, at: number) {
  if (at >= stream.keys.length) return "";
  const start = at > 0 ? stream.ends[at - 1] : stream.starts[at];
  let end = Math.min(stream.text.length, start + around);
  if (end < stream.text.length) {
    const slice = stream.text.slice(start, end);
    const space = Math.max(slice.lastIndexOf(" "), slice.lastIndexOf("\n"));
    if (space > 1) end = start + space;
  }
  const text = stream.text.slice(start, end).replace(/\s+/g, " ").trimEnd();
  return end < stream.text.length ? `${text}…` : text;
}

function boundary(stream: Stream) {
  return (token: number) => {
    if (token <= 0 || token >= stream.keys.length) return 6;
    if (stream.starts[token] === stream.ends[token - 1]) return 0;
    const previous = stream.keys[token - 1];
    const next = stream.keys[token];
    if (/[.!?:;]$/.test(previous) && /^[\p{Lu}\p{N}¿¡"(]/u.test(next)) return 4;
    if (/[,)\]"]$/.test(previous)) return 2;
    return 1;
  };
}

type Streams = { a: Stream; b: Stream; ka: Int32Array; kb: Int32Array };

function compareStreams({ a, b, ka, kb }: Streams, alphabet: number, moves: boolean) {
  const { runs, complete } = matchKeys(ka, kb, alphabet);
  const cleaned = absorb(toOps(runs, ka.length, kb.length), { a: weight(a), b: weight(b) });
  const slid = slide(cleaned, ka, kb, { a: boundary(a), b: boundary(b) });
  const ops = widen(slid, { forward: (op) => closesChange({ a, b }, op), backward: (op) => opensChange({ a, b }, op) });
  const changes = ops.filter((op) => !op.equal);
  const found = moves
    ? findMoves(changes, ka, kb, { a: (from, to) => countWords(a, from, to), b: (from, to) => countWords(b, from, to) })
    : { moves: [], changes };
  return { ops, changes: found.changes, moves: found.moves, complete };
}

function describe(op: Op, streams: Streams, left: Geometry, right: Geometry, furniture: boolean): Change {
  const { a, b } = streams;
  const kind = op.a0 === op.a1 ? "insert" : op.b0 === op.b1 ? "delete" : "replace";
  const home = kind === "delete" ? a : b;
  const from = kind === "delete" ? op.a0 : op.b0;
  const to = kind === "delete" ? op.a1 : op.b1;
  return {
    kind,
    furniture,
    removed: clipped(textOf(a, op.a0, op.a1), longest),
    added: clipped(textOf(b, op.b0, op.b1), longest),
    before: contextBefore(home, from),
    after: contextAfter(home, to),
    removedWords: countWords(a, op.a0, op.a1),
    addedWords: countWords(b, op.b0, op.b1),
    left: op.a0 < op.a1 ? left.boxes(a, op.a0, op.a1) : left.caret(a, op.a0),
    right: op.b0 < op.b1 ? right.boxes(b, op.b0, op.b1) : right.caret(b, op.b0),
  };
}

function anchorsOf(ops: Op[], streams: Streams, left: Geometry, right: Geometry) {
  const anchors: number[] = [];
  let lastA = -1;
  let lastB = -1;
  for (const op of ops) {
    if (!op.equal) continue;
    const length = op.a1 - op.a0;
    for (let offset = 0; offset < length; offset += sampleEvery) {
      const a = left.place(streams.a, op.a0 + offset);
      const b = right.place(streams.b, op.b0 + offset);
      if (a < lastA || b < lastB) continue;
      anchors.push(a, b);
      lastA = a;
      lastB = b;
    }
  }
  return anchors;
}

export function compareDocuments(leftPages: SourcePage[], rightPages: SourcePage[], measure: Measure = estimateWidth): Comparison {
  const [left, right] = layoutPair(leftPages, rightPages);
  const ids = new Map<string, number>();
  const encode = (keys: string[]) =>
    Int32Array.from(keys, (key) => {
      let id = ids.get(key);
      if (id === undefined) {
        id = ids.size;
        ids.set(key, id);
      }
      return id;
    });
  const body: Streams = { a: left.body, b: right.body, ka: encode(left.body.keys), kb: encode(right.body.keys) };
  const furniture: Streams = { a: left.furniture, b: right.furniture, ka: encode(left.furniture.keys), kb: encode(right.furniture.keys) };
  const leftShape = geometry(left, measure);
  const rightShape = geometry(right, measure);
  const main = compareStreams(body, ids.size, true);
  const edges = compareStreams(furniture, ids.size, false);
  const sorted = [...main.changes].sort((one, other) => one.b0 - other.b0 || one.a0 - other.a0);
  const placed = [
    ...main.moves.map((move) => ({ at: move.b0, change: { ...describe({ equal: false, ...move }, body, leftShape, rightShape, false), kind: "move" as const } })),
    ...sorted.map((op) => ({ at: op.b0, change: describe(op, body, leftShape, rightShape, false) })),
  ].sort((one, other) => one.at - other.at);
  const changes = [...edges.changes.map((op) => describe(op, furniture, leftShape, rightShape, true)), ...placed.map((entry) => entry.change)];
  return {
    changes,
    left: { pages: left.pages.length, textless: left.textless, words: left.words, repeated: left.repeated },
    right: { pages: right.pages.length, textless: right.textless, words: right.words, repeated: right.repeated },
    anchors: anchorsOf(main.ops, body, leftShape, rightShape),
    rough: !main.complete || !edges.complete,
  };
}
