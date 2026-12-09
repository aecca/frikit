export type DataFormat = "json" | "yaml" | "toml";

export type ConvertResult =
  | { ok: true; output: string }
  | { ok: false; error: string; line?: number };

class SyntaxProblem extends Error {
  line?: number;
  constructor(message: string, line?: number) {
    super(message);
    this.line = line;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stripComment(line: string): string {
  let quote: '"' | "'" | null = null;
  let escaped = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote === '"') {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') quote = null;
    } else if (quote === "'") {
      if (ch === "'") quote = null;
    } else {
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "#" && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i).trimEnd();
    }
  }
  return line.trimEnd();
}

function splitTopLevel(input: string, delimiter: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let depthSquare = 0;
  let depthCurly = 0;
  let quote: '"' | "'" | null = null;
  let escaped = false;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote === '"') {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') quote = null;
      continue;
    }
    if (quote === "'") {
      if (ch === "'") quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "[") depthSquare += 1;
    else if (ch === "]") depthSquare -= 1;
    else if (ch === "{") depthCurly += 1;
    else if (ch === "}") depthCurly -= 1;
    else if (ch === delimiter && depthSquare === 0 && depthCurly === 0) {
      parts.push(input.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(input.slice(start));
  return parts;
}

function unquoteString(raw: string): string {
  if (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) {
    try {
      return JSON.parse(raw) as string;
    } catch {
      return raw.slice(1, -1);
    }
  }
  if (raw.startsWith("'") && raw.endsWith("'") && raw.length >= 2) {
    return raw.slice(1, -1).replace(/''/g, "'");
  }
  return raw;
}

function parseYamlScalar(raw: string, lineNo?: number): unknown {
  const s = raw.trim();
  if (s === "" || s === "null" || s === "~" || s === "NULL" || s === "Null") return null;
  if (s === "true" || s === "True" || s === "TRUE") return true;
  if (s === "false" || s === "False" || s === "FALSE") return false;
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) return unquoteString(s);
  if (s.startsWith("[") && s.endsWith("]")) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    return splitTopLevel(inner, ",").map((item) => parseYamlScalar(item, lineNo));
  }
  if (s.startsWith("{") && s.endsWith("}")) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return {};
    const obj: Record<string, unknown> = {};
    for (const pair of splitTopLevel(inner, ",")) {
      const colon = findKeySep(pair, ":");
      if (colon < 0) throw new SyntaxProblem("Invalid inline mapping", lineNo);
      const key = unquoteString(pair.slice(0, colon).trim());
      obj[key] = parseYamlScalar(pair.slice(colon + 1), lineNo);
    }
    return obj;
  }
  if (/^[+-]?(?:0|[1-9]\d*)$/.test(s)) return Number.parseInt(s, 10);
  if (/^[+-]?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(s)) {
    const num = Number(s);
    if (Number.isFinite(num)) return num;
  }
  return s;
}

function findKeySep(text: string, sep: ":" | "="): number {
  let quote: '"' | "'" | null = null;
  let escaped = false;
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote === '"') {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') quote = null;
      continue;
    }
    if (quote === "'") {
      if (ch === "'") quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "[" || ch === "{") depth += 1;
    else if (ch === "]" || ch === "}") depth -= 1;
    else if (ch === sep && depth === 0) {
      if (sep === ":" && i + 1 < text.length && !/\s/.test(text[i + 1])) continue;
      return i;
    }
  }
  return -1;
}

type YamlLine = { indent: number; content: string; raw: string; lineNo: number };

export function parseYaml(input: string): unknown {
  const rawLines = input.replace(/\r\n?/g, "\n").split("\n");
  const lines: YamlLine[] = [];
  rawLines.forEach((raw, idx) => {
    const cleaned = stripComment(raw);
    const trimmed = cleaned.trim();
    if (!trimmed || trimmed === "---" || trimmed === "...") return;
    const indent = cleaned.length - cleaned.trimStart().length;
    lines.push({ indent, content: trimmed, raw, lineNo: idx + 1 });
  });
  if (lines.length === 0) return {};

  let cursor = 0;

  function parseBlock(minIndent: number): unknown {
    const first = lines[cursor];
    if (!first || first.indent < minIndent) return null;
    if (first.content === "-" || first.content.startsWith("- ")) {
      return parseSequence(first.indent);
    }
    if (findKeySep(first.content, ":") >= 0) {
      return parseMapping(first.indent);
    }
    cursor += 1;
    return parseYamlScalar(first.content, first.lineNo);
  }

  function readMultiline(parentIndent: number, mode: "|" | ">"): string {
    const startLine = lines[cursor - 1].lineNo;
    const collected: string[] = [];
    let blockIndent: number | null = null;
    for (let i = startLine; i < rawLines.length; i += 1) {
      const raw = rawLines[i];
      if (!raw.trim()) {
        collected.push("");
        continue;
      }
      const ind = raw.length - raw.trimStart().length;
      if (ind <= parentIndent) break;
      if (blockIndent === null) blockIndent = ind;
      collected.push(raw.slice(Math.min(ind, blockIndent)));
      // Advance cursor past any parsed lines inside this scalar
      while (cursor < lines.length && lines[cursor].lineNo <= i + 1) cursor += 1;
    }
    while (collected.length > 0 && collected[collected.length - 1] === "") collected.pop();
    return mode === "|" ? collected.join("\n") : collected.join(" ").replace(/\s+/g, " ").trim();
  }

  function parseSequence(seqIndent: number): unknown[] {
    const list: unknown[] = [];
    while (cursor < lines.length) {
      const line = lines[cursor];
      if (line.indent < seqIndent) break;
      if (line.indent > seqIndent || !(line.content === "-" || line.content.startsWith("- "))) break;
      const rest = line.content.slice(1).trim();
      cursor += 1;
      if (!rest) {
        list.push(cursor < lines.length && lines[cursor].indent > seqIndent ? parseBlock(lines[cursor].indent) : null);
        continue;
      }
      const colon = findKeySep(rest, ":");
      if (colon >= 0) {
        const itemIndent = line.indent + 2;
        const obj: Record<string, unknown> = {};
        const key = unquoteString(rest.slice(0, colon).trim());
        const valStr = rest.slice(colon + 1).trim();
        if (valStr === "|" || valStr === ">") obj[key] = readMultiline(line.indent, valStr);
        else if (valStr) obj[key] = parseYamlScalar(valStr, line.lineNo);
        else obj[key] = cursor < lines.length && lines[cursor].indent > itemIndent ? parseBlock(lines[cursor].indent) : null;
        if (cursor < lines.length && lines[cursor].indent >= itemIndent) {
          const extra = parseMapping(lines[cursor].indent);
          Object.assign(obj, extra);
        }
        list.push(obj);
      } else {
        list.push(parseYamlScalar(rest, line.lineNo));
      }
    }
    return list;
  }

  function parseMapping(mapIndent: number): Record<string, unknown> {
    const obj: Record<string, unknown> = {};
    while (cursor < lines.length) {
      const line = lines[cursor];
      if (line.indent < mapIndent) break;
      if (line.indent > mapIndent) {
        throw new SyntaxProblem(`Unexpected indentation`, line.lineNo);
      }
      if (line.content === "-" || line.content.startsWith("- ")) break;
      const colon = findKeySep(line.content, ":");
      if (colon < 0) throw new SyntaxProblem(`Expected "key: value"`, line.lineNo);
      const key = unquoteString(line.content.slice(0, colon).trim());
      const valStr = line.content.slice(colon + 1).trim();
      cursor += 1;
      if (valStr === "|" || valStr === ">") {
        obj[key] = readMultiline(line.indent, valStr);
      } else if (valStr) {
        obj[key] = parseYamlScalar(valStr, line.lineNo);
      } else if (cursor < lines.length && lines[cursor].indent > mapIndent) {
        obj[key] = parseBlock(lines[cursor].indent);
      } else if (cursor < lines.length && lines[cursor].indent === mapIndent && lines[cursor].content.startsWith("- ")) {
        obj[key] = parseSequence(mapIndent);
      } else {
        obj[key] = null;
      }
    }
    return obj;
  }

  return parseBlock(lines[0].indent);
}

function needsYamlQuotes(str: string): boolean {
  if (str === "") return true;
  if (/^(?:true|false|null|~|yes|no|on|off)$/i.test(str)) return true;
  if (/^[+-]?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(str)) return true;
  if (/^\s|\s$/.test(str)) return true;
  if (/[:#[\]{},&*?|<>=!%@`"'\\]/.test(str)) return true;
  return false;
}

function formatYamlKey(key: string): string {
  return /^[a-zA-Z0-9_.-]+$/.test(key) && !needsYamlQuotes(key) ? key : JSON.stringify(key);
}

export function formatYaml(value: unknown, indent = 0): string {
  const pad = " ".repeat(indent);
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean" || typeof value === "number") return String(value);
  if (typeof value === "string") {
    if (value.includes("\n")) {
      return `|\n${value
        .split("\n")
        .map((line) => `${pad}  ${line}`)
        .join("\n")}`;
    }
    return needsYamlQuotes(value) ? JSON.stringify(value) : value;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    return value
      .map((item) => {
        if (isPlainObject(item)) {
          const entries = Object.entries(item);
          if (entries.length === 0) return `${pad}- {}`;
          const [firstKey, firstVal] = entries[0];
          const firstRendered = isPlainObject(firstVal) || (Array.isArray(firstVal) && firstVal.length > 0)
            ? `\n${formatYaml(firstVal, indent + 4)}`
            : ` ${formatYaml(firstVal, indent + 2)}`;
          const rest = entries
            .slice(1)
            .map(([k, v]) => {
              const nested = isPlainObject(v) || (Array.isArray(v) && v.length > 0);
              return nested
                ? `${pad}  ${formatYamlKey(k)}:\n${formatYaml(v, indent + 4)}`
                : `${pad}  ${formatYamlKey(k)}: ${formatYaml(v, indent + 2)}`;
            })
            .join("\n");
          return rest ? `${pad}- ${formatYamlKey(firstKey)}:${firstRendered}\n${rest}` : `${pad}- ${formatYamlKey(firstKey)}:${firstRendered}`;
        }
        if (Array.isArray(item) && item.length > 0) {
          return `${pad}-\n${formatYaml(item, indent + 2)}`;
        }
        return `${pad}- ${formatYaml(item, indent + 2)}`;
      })
      .join("\n");
  }
  if (isPlainObject(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) return "{}";
    return entries
      .map(([k, v]) => {
        const keyStr = formatYamlKey(k);
        if ((isPlainObject(v) && Object.keys(v).length > 0) || (Array.isArray(v) && v.length > 0)) {
          return `${pad}${keyStr}:\n${formatYaml(v, indent + 2)}`;
        }
        return `${pad}${keyStr}: ${formatYaml(v, indent)}`;
      })
      .join("\n");
  }
  return String(value);
}

function splitDottedKeys(raw: string): string[] {
  return splitTopLevel(raw.trim(), ".").map((part) => unquoteString(part.trim())).filter(Boolean);
}

function ensureTable(root: Record<string, unknown>, path: string[]): Record<string, unknown> {
  let current: Record<string, unknown> = root;
  for (const segment of path) {
    const existing = current[segment];
    if (Array.isArray(existing) && existing.length > 0 && isPlainObject(existing[existing.length - 1])) {
      current = existing[existing.length - 1] as Record<string, unknown>;
    } else if (isPlainObject(existing)) {
      current = existing;
    } else {
      const next: Record<string, unknown> = {};
      current[segment] = next;
      current = next;
    }
  }
  return current;
}

function parseTomlValue(raw: string, lineNo?: number): unknown {
  const s = raw.trim();
  if (s === "true") return true;
  if (s === "false") return false;
  if (s.startsWith('"""') && s.endsWith('"""') && s.length >= 6) return s.slice(3, -3).replace(/^\n/, "");
  if (s.startsWith("'''") && s.endsWith("'''") && s.length >= 6) return s.slice(3, -3).replace(/^\n/, "");
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) return unquoteString(s);
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) return s.slice(1, -1);
  if (s.startsWith("[") && s.endsWith("]")) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    return splitTopLevel(inner, ",")
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => parseTomlValue(item, lineNo));
  }
  if (s.startsWith("{") && s.endsWith("}")) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return {};
    const obj: Record<string, unknown> = {};
    for (const pair of splitTopLevel(inner, ",")) {
      const cleaned = pair.trim();
      if (!cleaned) continue;
      const eq = findKeySep(cleaned, "=");
      if (eq < 0) throw new SyntaxProblem("Invalid inline table entry", lineNo);
      const path = splitDottedKeys(cleaned.slice(0, eq));
      const target = ensureTable(obj, path.slice(0, -1));
      target[path[path.length - 1]] = parseTomlValue(cleaned.slice(eq + 1), lineNo);
    }
    return obj;
  }
  const cleanNum = s.replace(/_/g, "");
  if (/^[+-]?\d+$/.test(cleanNum)) return Number.parseInt(cleanNum, 10);
  if (/^0x[0-9a-fA-F]+$/i.test(cleanNum)) return Number.parseInt(cleanNum, 16);
  if (/^[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(cleanNum)) {
    const num = Number(cleanNum);
    if (Number.isFinite(num)) return num;
  }
  if (/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(s)) {
    return s;
  }
  throw new SyntaxProblem(`Invalid TOML value: ${s}`, lineNo);
}

function bracketBalance(text: string): number {
  let balance = 0;
  let quote: '"' | "'" | null = null;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote === '"') {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') quote = null;
      continue;
    }
    if (quote === "'") {
      if (ch === "'") quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "[" || ch === "{") balance += 1;
    else if (ch === "]" || ch === "}") balance -= 1;
  }
  return balance;
}

export function parseToml(input: string): Record<string, unknown> {
  const lines = input.replace(/\r\n?/g, "\n").split("\n");
  const root: Record<string, unknown> = {};
  let currentTable: Record<string, unknown> = root;

  for (let i = 0; i < lines.length; i += 1) {
    const lineNo = i + 1;
    const cleaned = stripComment(lines[i]).trim();
    if (!cleaned) continue;

    if (cleaned.startsWith("[[") && cleaned.endsWith("]]")) {
      const path = splitDottedKeys(cleaned.slice(2, -2));
      if (path.length === 0) throw new SyntaxProblem("Empty array table header", lineNo);
      const parent = ensureTable(root, path.slice(0, -1));
      const key = path[path.length - 1];
      const existing = parent[key];
      const entry: Record<string, unknown> = {};
      if (Array.isArray(existing)) existing.push(entry);
      else parent[key] = [entry];
      currentTable = entry;
      continue;
    }

    if (cleaned.startsWith("[") && cleaned.endsWith("]")) {
      const path = splitDottedKeys(cleaned.slice(1, -1));
      if (path.length === 0) throw new SyntaxProblem("Empty table header", lineNo);
      currentTable = ensureTable(root, path);
      continue;
    }

    const eq = findKeySep(cleaned, "=");
    if (eq < 0) throw new SyntaxProblem(`Expected "key = value"`, lineNo);
    const keyPath = splitDottedKeys(cleaned.slice(0, eq));
    let valPart = cleaned.slice(eq + 1).trim();

    // Handle multi-line arrays / inline tables / triple-quoted strings
    if ((valPart.startsWith('"""') && !valPart.slice(3).includes('"""')) || (valPart.startsWith("'''") && !valPart.slice(3).includes("'''"))) {
      const delim = valPart.slice(0, 3);
      while (i + 1 < lines.length) {
        i += 1;
        valPart += `\n${lines[i]}`;
        if (lines[i].includes(delim)) break;
      }
    } else {
      let balance = bracketBalance(valPart);
      while (balance > 0 && i + 1 < lines.length) {
        i += 1;
        const nextLine = stripComment(lines[i]).trim();
        valPart += ` ${nextLine}`;
        balance = bracketBalance(valPart);
      }
    }

    const target = ensureTable(currentTable, keyPath.slice(0, -1));
    target[keyPath[keyPath.length - 1]] = parseTomlValue(valPart, lineNo);
  }

  return root;
}

function formatTomlKey(key: string): string {
  return /^[A-Za-z0-9_-]+$/.test(key) ? key : JSON.stringify(key);
}

function formatTomlInline(value: unknown): string {
  if (value === null || value === undefined) return '""';
  if (typeof value === "boolean" || typeof value === "number") return String(value);
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(formatTomlInline).join(", ")}]`;
  if (isPlainObject(value)) {
    return `{ ${Object.entries(value)
      .map(([k, v]) => `${formatTomlKey(k)} = ${formatTomlInline(v)}`)
      .join(", ")} }`;
  }
  return JSON.stringify(String(value));
}

export function formatToml(value: unknown): string {
  if (!isPlainObject(value)) {
    throw new SyntaxProblem("TOML root must be an object/table");
  }
  const sections: string[] = [];

  function writeTable(obj: Record<string, unknown>, prefix: string[]) {
    const simpleLines: string[] = [];
    const nestedTables: [string, Record<string, unknown>][] = [];
    const arrayTables: [string, Record<string, unknown>[]][] = [];

    for (const [key, val] of Object.entries(obj)) {
      if (val === undefined || val === null) continue;
      if (isPlainObject(val)) {
        nestedTables.push([key, val]);
      } else if (Array.isArray(val) && val.length > 0 && val.every(isPlainObject)) {
        arrayTables.push([key, val]);
      } else {
        simpleLines.push(`${formatTomlKey(key)} = ${formatTomlInline(val)}`);
      }
    }

    if (prefix.length > 0 && (simpleLines.length > 0 || (nestedTables.length === 0 && arrayTables.length === 0))) {
      sections.push(`[${prefix.map(formatTomlKey).join(".")}]\n${simpleLines.join("\n")}`.trim());
    } else if (simpleLines.length > 0) {
      sections.push(simpleLines.join("\n"));
    }

    for (const [key, child] of nestedTables) {
      writeTable(child, [...prefix, key]);
    }
    for (const [key, list] of arrayTables) {
      const fullPath = [...prefix, key].map(formatTomlKey).join(".");
      for (const item of list) {
        const lines: string[] = [`[[${fullPath}]]`];
        for (const [k, v] of Object.entries(item)) {
          if (v === undefined || v === null) continue;
          lines.push(`${formatTomlKey(k)} = ${formatTomlInline(v)}`);
        }
        sections.push(lines.join("\n"));
      }
    }
  }

  writeTable(value, []);
  return sections.join("\n\n");
}

export function detectFormat(input: string): DataFormat {
  const trimmed = input.trim();
  if (!trimmed) return "json";
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      JSON.parse(trimmed);
      return "json";
    } catch {
      // Fall through to TOML/YAML heuristics
    }
  }
  const lines = trimmed.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
  if (lines.some((line) => /^\[{1,2}[^\]=]+\]{1,2}$/.test(line)) || lines.some((line) => /^[A-Za-z0-9_.-]+\s*=/.test(line))) {
    return "toml";
  }
  return "yaml";
}

export function convertData(input: string, from: DataFormat, to: DataFormat): ConvertResult {
  const trimmed = input.trim();
  if (!trimmed) return { ok: true, output: "" };

  try {
    let parsed: unknown;
    if (from === "json") parsed = JSON.parse(trimmed);
    else if (from === "yaml") parsed = parseYaml(trimmed);
    else parsed = parseToml(trimmed);

    if (to === "json") return { ok: true, output: JSON.stringify(parsed, null, 2) };
    if (to === "yaml") return { ok: true, output: formatYaml(parsed) };
    return { ok: true, output: formatToml(parsed) };
  } catch (error) {
    if (error instanceof SyntaxProblem) return { ok: false, error: error.message, line: error.line };
    return { ok: false, error: error instanceof Error ? error.message : "Invalid input" };
  }
}

export type Converted = { from: DataFormat; to: DataFormat; result: ConvertResult };

export function otherFormat(format: DataFormat): DataFormat {
  return format === "json" ? "yaml" : "json";
}

export function convertText(input: string, chosen: DataFormat | null, to: DataFormat): Converted {
  const from = chosen ?? detectFormat(input);
  const target = to === from ? otherFormat(from) : to;
  return { from, to: target, result: convertData(input, from, target) };
}
