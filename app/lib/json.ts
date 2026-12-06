export const spacings = ["two", "four", "tab", "none"] as const;

export type Spacing = (typeof spacings)[number];

export type JsonProblem =
  | "empty"
  | "unclosed"
  | "unclosedString"
  | "trailingComma"
  | "missingComma"
  | "expectedComma"
  | "missingColon"
  | "missingValue"
  | "expectedKey"
  | "unquotedKey"
  | "expectedValue"
  | "singleQuotes"
  | "curlyQuotes"
  | "comment"
  | "word"
  | "number"
  | "decimalComma"
  | "escape"
  | "lineBreak"
  | "control"
  | "invisible"
  | "wrongClose"
  | "extra";

type Closer = "}" | "]";

export type JsonError = {
  problem: JsonProblem;
  offset: number;
  length: number;
  line: number;
  column: number;
  found?: string;
  closer?: Closer;
  openLine?: number;
};

export type JsonResult = { valid: true; text: string } | { valid: false; error: JsonError };

type Container = { names: string[] | null; values: Value[] };
type Value = string | Container;
type Frame = { node: Container; start: number };
type Failure = { problem: JsonProblem; offset: number; length?: number; found?: string; frame?: Frame };
type State = "top" | "item" | "key" | "colon" | "value" | "after" | "done";

const units: Record<Spacing, string> = { two: "  ", four: "    ", tab: "\t", none: "" };
const escapes = new Set(['"', "\\", "/", "b", "f", "n", "r", "t"]);
const numberPattern = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const numberToken = /[-+.\w]+/y;
const wordPattern = /[\p{L}_$][\p{L}\p{N}_$]*/uy;
const keyPattern = /[\p{L}\p{N}_$-]+/uy;
const hex4 = /^[0-9a-fA-F]{4}$/;
const curlyQuotes = /[\u201c\u201d\u201e\u201f\u2033\u2018\u2019\u201a\u201b\u2032]/;
const invisible = /[\u00a0\u1680\u2000-\u200b\u2028\u2029\u202f\u205f\u2060\u3000\ufeff]/;

function isSpace(code: number) {
  return code === 32 || code === 10 || code === 13 || code === 9;
}

function isDigit(char: string | undefined) {
  return char !== undefined && char >= "0" && char <= "9";
}

function charAt(text: string, at: number) {
  return String.fromCodePoint(text.codePointAt(at) ?? 0);
}

function closerOf(frame: Frame): Closer {
  return frame.node.names ? "}" : "]";
}

function match(pattern: RegExp, text: string, at: number) {
  pattern.lastIndex = at;
  return pattern.exec(text)?.[0] ?? "";
}

function scanString(text: string, start: number): number | Failure {
  let at = start + 1;
  while (at < text.length) {
    const code = text.charCodeAt(at);
    if (code === 34) return at + 1;
    if (code === 92) {
      if (at + 1 >= text.length) break;
      const next = text[at + 1];
      if (next === "u") {
        if (!hex4.test(text.slice(at + 2, at + 6))) return { problem: "escape", offset: at, length: 2 };
        at += 6;
      } else if (escapes.has(next)) at += 2;
      else return { problem: "escape", offset: at, length: 2 };
      continue;
    }
    if (code < 32) return { problem: code === 10 || code === 13 ? "lineBreak" : "control", offset: at };
    at++;
  }
  return { problem: "unclosedString", offset: start };
}

function tokenLength(text: string, at: number) {
  if (text[at] === '"') {
    const end = scanString(text, at);
    return typeof end === "number" ? end - at : 1;
  }
  return Math.max(1, match(numberToken, text, at).length, match(wordPattern, text, at).length);
}

function noise(text: string, at: number): Failure | undefined {
  if (text[at] === "/" && (text[at + 1] === "/" || text[at + 1] === "*")) return { problem: "comment", offset: at, length: 2 };
  if (invisible.test(text[at])) return { problem: "invisible", offset: at };
  return undefined;
}

function wrongQuote(text: string, at: number): Failure | undefined {
  if (text[at] === "'") return { problem: "singleQuotes", offset: at };
  if (curlyQuotes.test(text[at])) return { problem: "curlyQuotes", offset: at };
  return undefined;
}

function parse(text: string): { value: Value } | Failure {
  const stack: Frame[] = [];
  let root: Value | undefined;
  let state = "top" as State;
  let comma = -1;
  let key = "";
  let at = text.charCodeAt(0) === 0xfeff ? 1 : 0;

  function add(value: Value) {
    const frame = stack.at(-1);
    if (!frame) root = value;
    else {
      frame.node.names?.push(key);
      frame.node.values.push(value);
    }
    state = frame ? "after" : "done";
  }

  function open(names: string[] | null) {
    const node: Container = { names, values: [] };
    add(node);
    stack.push({ node, start: at });
    state = names ? "key" : "item";
    comma = -1;
    at++;
  }

  function close() {
    stack.pop();
    state = stack.length > 0 ? "after" : "done";
    at++;
  }

  function readValue(frame: Frame | undefined): Failure | undefined {
    const char = text[at];
    if (char === "{") return void open([]);
    if (char === "[") return void open(null);
    if (char === "]" && state === "item" && comma < 0) return void close();
    if (char === '"') {
      const end = scanString(text, at);
      if (typeof end !== "number") return end;
      add(text.slice(at, end));
      at = end;
      return undefined;
    }
    if (char === "-" || char === "+" || char === "." || isDigit(char)) {
      const token = match(numberToken, text, at);
      if (match(numberPattern, text, at) !== token) return { problem: "number", offset: at, length: token.length };
      add(token);
      at += token.length;
      return undefined;
    }
    const word = match(wordPattern, text, at);
    if (word) {
      if (word !== "true" && word !== "false" && word !== "null") {
        return { problem: "word", offset: at, length: word.length, found: word };
      }
      add(word);
      at += word.length;
      return undefined;
    }
    const other = wrongQuote(text, at) ?? noise(text, at);
    if (other) return other;
    if ((char === "]" || char === "}") && state === "item" && comma >= 0) return { problem: "trailingComma", offset: comma };
    if (char === "}" && state === "item" && frame) return { problem: "wrongClose", offset: at, frame };
    if (char === "," || ((char === "}" || char === "]") && state === "value")) return { problem: "missingValue", offset: at };
    const found = charAt(text, at);
    return { problem: "expectedValue", offset: at, length: found.length, found };
  }

  function readKey(): Failure | undefined {
    const char = text[at];
    if (char === '"') {
      const end = scanString(text, at);
      if (typeof end !== "number") return end;
      key = text.slice(at, end);
      at = end;
      state = "colon";
      return undefined;
    }
    if (char === "}") {
      if (comma >= 0) return { problem: "trailingComma", offset: comma };
      close();
      return undefined;
    }
    const other = wrongQuote(text, at) ?? noise(text, at);
    if (other) return other;
    if (at === comma + 1 && isDigit(char) && isDigit(text[comma - 1])) return { problem: "decimalComma", offset: comma };
    const name = match(keyPattern, text, at);
    if (name) return { problem: "unquotedKey", offset: at, length: name.length, found: name };
    const found = charAt(text, at);
    return { problem: "expectedKey", offset: at, length: found.length, found };
  }

  function readAfter(frame: Frame): Failure | undefined {
    const char = text[at];
    if (char === ",") {
      comma = at;
      state = frame.node.names ? "key" : "item";
      at++;
      return undefined;
    }
    if (char === "}" || char === "]") {
      if (char !== closerOf(frame)) return { problem: "wrongClose", offset: at, frame };
      close();
      return undefined;
    }
    const other = noise(text, at);
    if (other) return other;
    const startsValue =
      char === '"' || char === "{" || char === "[" || char === "-" || isDigit(char) || wrongQuote(text, at) !== undefined;
    if (startsValue || match(wordPattern, text, at)) return { problem: "missingComma", offset: at, length: tokenLength(text, at) };
    const found = charAt(text, at);
    return { problem: "expectedComma", offset: at, length: found.length, found, frame };
  }

  for (;;) {
    while (at < text.length && isSpace(text.charCodeAt(at))) at++;
    const frame = stack.at(-1);
    if (at >= text.length) {
      if (root !== undefined && state === "done") return { value: root };
      if (!frame) return { problem: "empty", offset: 0, length: 0 };
      return { problem: "unclosed", offset: frame.start, frame };
    }
    let failure: Failure | undefined;
    if (state === "top" || state === "item" || state === "value") failure = readValue(frame);
    else if (state === "key") failure = readKey();
    else if (state === "colon") {
      if (text[at] === ":") {
        state = "value";
        at++;
      } else failure = noise(text, at) ?? { problem: "missingColon", offset: at };
    } else if (state === "after" && frame) failure = readAfter(frame);
    else failure = noise(text, at) ?? { problem: "extra", offset: at };
    if (failure) return failure;
  }
}

function keyOf(name: string) {
  return name.includes("\\") ? (JSON.parse(name) as string) : name.slice(1, -1);
}

function sortedOrder(names: string[]) {
  const keys = names.map(keyOf);
  return keys.map((_, index) => index).sort((a, b) => (keys[a] < keys[b] ? -1 : keys[a] > keys[b] ? 1 : 0));
}

function print(root: Value, spacing: Spacing, sortKeys: boolean) {
  const unit = units[spacing];
  const breakLine = spacing === "none" ? "" : "\n";
  const colon = spacing === "none" ? ":" : ": ";
  const pads = [""];
  const pad = (depth: number) => {
    while (pads.length <= depth) pads.push(pads[pads.length - 1] + unit);
    return pads[depth];
  };
  const out: string[] = [];
  const stack: { node: Container; order: number[] | null; index: number; depth: number }[] = [];

  function write(value: Value, depth: number) {
    if (typeof value === "string") {
      out.push(value);
      return;
    }
    if (value.values.length === 0) {
      out.push(value.names ? "{}" : "[]");
      return;
    }
    out.push(value.names ? "{" : "[");
    stack.push({ node: value, order: value.names && sortKeys ? sortedOrder(value.names) : null, index: 0, depth });
  }

  write(root, 0);
  while (stack.length > 0) {
    const cursor = stack[stack.length - 1];
    const { node, depth } = cursor;
    if (cursor.index === node.values.length) {
      stack.pop();
      out.push(breakLine + pad(depth) + (node.names ? "}" : "]"));
      continue;
    }
    const index = cursor.order ? cursor.order[cursor.index] : cursor.index;
    out.push((cursor.index > 0 ? "," : "") + breakLine + pad(depth + 1) + (node.names ? node.names[index] + colon : ""));
    cursor.index++;
    write(node.values[index], depth + 1);
  }
  return out.join("");
}

function codePoints(text: string) {
  let count = text.length;
  for (let index = 1; index < text.length; index++) {
    const code = text.charCodeAt(index);
    const previous = text.charCodeAt(index - 1);
    if (code >= 0xdc00 && code <= 0xdfff && previous >= 0xd800 && previous <= 0xdbff) count--;
  }
  return count;
}

export function locate(text: string, offset: number) {
  let line = 1;
  let start = 0;
  for (let index = text.indexOf("\n"); index !== -1 && index < offset; index = text.indexOf("\n", index + 1)) {
    line++;
    start = index + 1;
  }
  return { line, column: codePoints(text.slice(start, offset)) + 1 };
}

export function formatJson(text: string, spacing: Spacing, sortKeys = false): JsonResult {
  const parsed = parse(text);
  if ("value" in parsed) return { valid: true, text: print(parsed.value, spacing, sortKeys) };
  const { problem, offset, length = 1, found, frame } = parsed;
  return {
    valid: false,
    error: {
      problem,
      offset,
      length,
      ...locate(text, offset),
      ...(found === undefined ? {} : { found }),
      ...(frame ? { closer: closerOf(frame), openLine: locate(text, frame.start).line } : {}),
    },
  };
}
