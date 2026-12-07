import { decodeBytes } from "~/lib/csv";

export const longest = 200_000;

const binary = /[\u0000-\u0008\u000b\u000e-\u001f\u007f]/;

export function textOf(bytes: Uint8Array) {
  const text = decodeBytes(bytes);
  return binary.test(text) ? null : text;
}

const fenced = /^[ \t]*(`{3,}|~{3,})[ \t]*mermaid\b[^\n]*\n([\s\S]*?)\n[ \t]*\1[ \t]*$/m;

export function diagramIn(text: string): { code: string; offset: number } {
  const normal = text.replace(/\r\n?/g, "\n");
  const match = fenced.exec(normal);
  if (!match) return { code: normal, offset: 0 };
  const before = normal.slice(0, match.index ?? 0);
  return { code: match[2], offset: before.split("\n").length };
}

const sqlStart = /^\s*(?:(?:--[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/)\s*)*(?:create|alter|drop|set|use|begin|pragma|insert|start|comment|grant)\b/i;

export function isSql(text: string) {
  return sqlStart.test(text) && new RegExp(createTable.source, "i").test(stripComments(text));
}

function stripComments(sql: string) {
  let out = "";
  let index = 0;
  while (index < sql.length) {
    const char = sql[index];
    const next = sql[index + 1];
    if (char === "'" || char === '"' || char === "`") {
      const end = closingQuote(sql, index, char);
      out += sql.slice(index, end);
      index = end;
    } else if (char === "-" && next === "-") {
      const end = sql.indexOf("\n", index);
      index = end === -1 ? sql.length : end;
    } else if (char === "#" && (index === 0 || /\s/.test(sql[index - 1]))) {
      const end = sql.indexOf("\n", index);
      index = end === -1 ? sql.length : end;
    } else if (char === "/" && next === "*") {
      const end = sql.indexOf("*/", index + 2);
      out += " ";
      index = end === -1 ? sql.length : end + 2;
    } else {
      out += char;
      index++;
    }
  }
  return out;
}

function closingQuote(text: string, start: number, quote: string) {
  let index = start + 1;
  while (index < text.length) {
    if (text[index] === "\\" && quote !== "`") {
      index += 2;
      continue;
    }
    if (text[index] === quote) {
      if (text[index + 1] === quote) {
        index += 2;
        continue;
      }
      return index + 1;
    }
    index++;
  }
  return text.length;
}

function closingParen(text: string, open: number) {
  let depth = 0;
  let index = open;
  while (index < text.length) {
    const char = text[index];
    if (char === "'" || char === '"' || char === "`") {
      index = closingQuote(text, index, char);
      continue;
    }
    if (char === "[") {
      const end = text.indexOf("]", index);
      index = end === -1 ? text.length : end + 1;
      continue;
    }
    if (char === "(") depth++;
    if (char === ")") {
      depth--;
      if (depth === 0) return index;
    }
    index++;
  }
  return -1;
}

function splitTop(text: string, separator: string) {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    if (char === "'" || char === '"' || char === "`") {
      index = closingQuote(text, index, char);
      continue;
    }
    if (char === "[") {
      const end = text.indexOf("]", index);
      index = end === -1 ? text.length : end + 1;
      continue;
    }
    if (char === "(") depth++;
    else if (char === ")") depth--;
    else if (char === separator && depth === 0) {
      parts.push(text.slice(from, index));
      from = index + 1;
    }
    index++;
  }
  parts.push(text.slice(from));
  return parts.map((part) => part.trim()).filter(Boolean);
}

function words(text: string) {
  const out: string[] = [];
  let index = 0;
  while (index < text.length) {
    if (/\s/.test(text[index])) {
      index++;
      continue;
    }
    let end = index;
    let depth = 0;
    while (end < text.length && (depth > 0 || !/\s/.test(text[end]))) {
      const char = text[end];
      if (char === "'" || char === '"' || char === "`") {
        end = closingQuote(text, end, char);
        continue;
      }
      if (char === "[") {
        const close = text.indexOf("]", end);
        end = close === -1 ? text.length : close + 1;
        continue;
      }
      if (char === "(") depth++;
      if (char === ")") depth--;
      end++;
    }
    out.push(text.slice(index, end));
    index = end;
  }
  return out;
}

function unquote(part: string) {
  const first = part[0];
  const last = part.at(-1);
  if ((first === '"' && last === '"') || (first === "`" && last === "`") || (first === "[" && last === "]")) return part.slice(1, -1);
  return part;
}

function nameOf(raw: string) {
  const parts: string[] = [];
  let index = 0;
  let current = "";
  while (index < raw.length) {
    const char = raw[index];
    if (char === '"' || char === "`") {
      const end = closingQuote(raw, index, char);
      current += raw.slice(index, end);
      index = end;
      continue;
    }
    if (char === "[") {
      const end = raw.indexOf("]", index);
      const stop = end === -1 ? raw.length : end + 1;
      current += raw.slice(index, stop);
      index = stop;
      continue;
    }
    if (char === ".") {
      parts.push(current);
      current = "";
      index++;
      continue;
    }
    current += char;
    index++;
  }
  parts.push(current);
  return unquote(parts.at(-1)?.trim() ?? "");
}

function columnsOf(list: string) {
  return splitTop(list, ",").map((part) => nameOf(words(part)[0] ?? ""));
}

const identifier = String.raw`(?:"(?:[^"]|"")+"|\`[^\`]+\`|\[[^\]]+\]|[^\s(),;"\`\[]+)`;
const qualified = String.raw`${identifier}(?:\s*\.\s*${identifier})*`;
const createTable = new RegExp(
  String.raw`\bcreate\s+(?:or\s+replace\s+)?(?:(?:global|local)\s+)?(?:(?:temp|temporary|unlogged|virtual)\s+)?table\s+(?:if\s+not\s+exists\s+)?(${qualified})\s*\(`,
  "gi",
);
const alterTable = new RegExp(String.raw`\balter\s+table\s+(?:only\s+)?(?:if\s+exists\s+)?(${qualified})\s+([\s\S]*?)(?=;|\balter\s+table\b|\bcreate\s+|$)`, "gi");
const foreignKey = new RegExp(String.raw`foreign\s+key\s*\(([^)]*)\)\s*references\s+(${qualified})\s*(?:\(([^)]*)\))?`, "i");

type Column = { name: string; type: string; primary: boolean; unique: boolean; required: boolean };
type Link = { child: string; columns: string[]; parent: string };
type Table = { name: string; columns: Column[]; primary: string[]; unique: string[][] };

const typeStops = new Set([
  "not", "null", "default", "primary", "unique", "references", "check", "constraint", "auto_increment", "autoincrement",
  "identity", "generated", "collate", "comment", "on", "as", "key", "invisible", "visible", "storage", "column_format",
]);

const typeNames: Record<string, string> = {
  "character varying": "varchar",
  "double precision": "double",
  "timestamp with time zone": "timestamptz",
  "timestamp without time zone": "timestamp",
  "time with time zone": "timetz",
  "time without time zone": "time",
  "bit varying": "varbit",
};

function typeOf(parts: string[]) {
  const raw = parts.join(" ").replace(/\s*\(\s*/g, "(").replace(/\s*,\s*/g, ",").replace(/\s*\)/g, ")");
  const known = Object.entries(typeNames).find(([long]) => raw.toLowerCase().startsWith(long));
  const named = known ? known[1] + raw.slice(known[0].length) : raw;
  const joined = named.replace(/\s+/g, "_").replace(/["`]/g, "");
  return /^[A-Za-z_]/.test(joined) ? joined : `t_${joined}`;
}

function attributeName(name: string) {
  const clean = name.replace(/\s+/g, "_").replace(/[^\p{L}\p{N}_-]/gu, "");
  if (!clean) return "_";
  return /^\p{N}/u.test(clean) ? `_${clean}` : clean;
}

function columnOf(item: string, table: Table, links: Link[]) {
  const [rawName, ...rest] = words(item);
  const name = nameOf(rawName);
  if (!name) return;
  const typeWords: string[] = [];
  let index = 0;
  while (index < rest.length) {
    const word = rest[index].toLowerCase();
    if (typeStops.has(word.replace(/\(.*$/s, ""))) break;
    if ((word === "character" || word === "char") && rest[index + 1]?.toLowerCase() === "set") break;
    typeWords.push(rest[index]);
    index++;
  }
  const tail = rest.slice(index).join(" ");
  const lower = tail.toLowerCase();
  const column: Column = {
    name,
    type: typeWords.length > 0 ? typeOf(typeWords) : "any",
    primary: /\bprimary\s+key\b/.test(lower),
    unique: /\bunique\b/.test(lower),
    required: /\bnot\s+null\b/.test(lower) || /\bprimary\s+key\b/.test(lower),
  };
  table.columns.push(column);
  const reference = new RegExp(String.raw`\breferences\s+(${qualified})`, "i").exec(tail);
  if (reference) links.push({ child: table.name, columns: [name], parent: nameOf(reference[1]) });
}

const constraintStart =
  /^(?:constraint\b|primary\s+key\b|foreign\s+key\b|unique\s*(?:key|index)?\s*[\w"`]*\s*\(|check\s*\(|exclude\b|period\s+for\b|like\s|(?:fulltext|spatial)\b|(?:key|index)\b(?:\s+[\w"`]+)?\s*\(\s*[\p{L}_"`])/iu;

function constraintOf(item: string, table: Table, links: Link[]) {
  const body = item.replace(/^constraint\s+\S+\s+/i, "");
  const primary = /^primary\s+key\s*(?:\w+\s*)?\(([^)]*)\)/i.exec(body);
  if (primary) {
    table.primary.push(...columnsOf(primary[1]));
    return;
  }
  const foreign = foreignKey.exec(body);
  if (foreign && /^foreign\b/i.test(body)) {
    links.push({ child: table.name, columns: columnsOf(foreign[1]), parent: nameOf(foreign[2]) });
    return;
  }
  const unique = /^unique(?:\s+(?:key|index))?(?:\s+[^\s(]+)?\s*\(([^)]*)\)/i.exec(body);
  if (unique) table.unique.push(columnsOf(unique[1]));
}

function entityName(name: string) {
  return /^[\p{L}_][\p{L}\p{N}_-]*$/u.test(name) ? name : `"${name.replace(/"/g, "'")}"`;
}

function same(a: string[], b: string[]) {
  return a.length === b.length && a.every((name) => b.some((other) => other.toLowerCase() === name.toLowerCase()));
}

export function sqlToMermaid(sql: string): { code: string; tables: number; relations: number } | null {
  const clean = stripComments(sql);
  const tables = new Map<string, Table>();
  const links: Link[] = [];
  for (const match of clean.matchAll(createTable)) {
    const name = nameOf(match[1]);
    const open = (match.index ?? 0) + match[0].length - 1;
    const close = closingParen(clean, open);
    if (!name || close === -1) continue;
    const table: Table = { name, columns: [], primary: [], unique: [] };
    tables.set(name.toLowerCase(), table);
    for (const item of splitTop(clean.slice(open + 1, close), ",")) {
      if (constraintStart.test(item)) constraintOf(item, table, links);
      else columnOf(item, table, links);
    }
  }
  if (tables.size === 0) return null;
  for (const match of clean.matchAll(alterTable)) {
    const table = tables.get(nameOf(match[1]).toLowerCase());
    if (!table) continue;
    for (const action of splitTop(match[2], ",")) {
      const body = action.replace(/^add\s+/i, "");
      if (/^(?:constraint\s+\S+\s+)?(?:primary|foreign|unique)\b/i.test(body)) constraintOf(body, table, links);
    }
  }

  const lines = ["erDiagram"];
  for (const table of tables.values()) {
    const keys = new Set(table.primary.map((name) => name.toLowerCase()));
    const foreign = new Set(links.filter((link) => link.child === table.name).flatMap((link) => link.columns.map((name) => name.toLowerCase())));
    lines.push(`    ${entityName(table.name)} {`);
    for (const column of table.columns) {
      const lower = column.name.toLowerCase();
      const marks = [
        column.primary || keys.has(lower) ? "PK" : "",
        foreign.has(lower) ? "FK" : "",
        column.unique || table.unique.some((set) => set.length === 1 && set[0].toLowerCase() === lower) ? "UK" : "",
      ].filter(Boolean);
      const attribute = attributeName(column.name);
      const note = attribute === column.name ? "" : ` "${column.name.replace(/"/g, "'")}"`;
      lines.push(`        ${column.type} ${attribute}${marks.length > 0 ? ` ${marks.join(", ")}` : ""}${note}`);
    }
    lines.push("    }");
  }

  let relations = 0;
  for (const link of links) {
    const child = tables.get(link.child.toLowerCase());
    if (!child) continue;
    const parent = tables.get(link.parent.toLowerCase())?.name ?? link.parent;
    const columns = link.columns.map((name) => child.columns.find((column) => column.name.toLowerCase() === name.toLowerCase()));
    const keys = [...child.primary, ...child.columns.filter((column) => column.primary).map((column) => column.name)];
    const required = columns.every((column) => column?.required || keys.some((key) => key.toLowerCase() === column?.name.toLowerCase()));
    const single = link.columns.length === 1 ? columns[0] : undefined;
    const unique = Boolean(single?.unique || single?.primary) || same(link.columns, keys) || child.unique.some((set) => same(set, link.columns));
    const identifying = link.columns.every((name) => keys.some((key) => key.toLowerCase() === name.toLowerCase()));
    const left = required ? "||" : "|o";
    const right = unique ? "o|" : "o{";
    const line = identifying ? "--" : "..";
    lines.push(`    ${entityName(parent)} ${left}${line}${right} ${entityName(child.name)} : "${link.columns.join(", ").replace(/"/g, "'")}"`);
    relations++;
  }
  return { code: lines.join("\n"), tables: tables.size, relations };
}
