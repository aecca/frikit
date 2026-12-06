export type CodeLanguage = "json" | "yaml" | "toml" | "sql" | "html" | "plain";

export type TokenKind = "plain" | "key" | "string" | "number" | "keyword" | "boolean" | "comment" | "punct" | "tag" | "attr";

export type CodeToken = { kind: TokenKind; value: string };

const MAX_HIGHLIGHT_CHARS = 80_000;

const sqlKeywords = new Set([
  "SELECT", "DISTINCT", "FROM", "WHERE", "AND", "OR", "NOT", "IN", "IS", "NULL", "AS",
  "JOIN", "INNER", "LEFT", "RIGHT", "FULL", "OUTER", "CROSS", "ON", "USING",
  "GROUP", "BY", "HAVING", "ORDER", "ASC", "DESC", "LIMIT", "OFFSET",
  "UNION", "ALL", "INTERSECT", "EXCEPT", "WITH", "RECURSIVE",
  "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE",
  "CREATE", "TABLE", "VIEW", "INDEX", "IF", "EXISTS", "ALTER", "DROP",
  "PRIMARY", "KEY", "FOREIGN", "REFERENCES", "DEFAULT", "CONSTRAINT", "UNIQUE",
  "CASE", "WHEN", "THEN", "ELSE", "END", "BETWEEN", "LIKE", "ILIKE", "CAST",
  "RETURNING", "OVER", "PARTITION", "INTEGER", "TEXT", "REAL", "NUMERIC", "BOOLEAN",
  "VARCHAR", "TIMESTAMP", "DATE", "COUNT", "SUM", "AVG", "MIN", "MAX", "COALESCE",
]);

function pushToken(out: CodeToken[], kind: TokenKind, value: string) {
  if (!value) return;
  const last = out.at(-1);
  if (last && last.kind === kind) last.value += value;
  else out.push({ kind, value });
}

function tokenizeJson(code: string): CodeToken[] {
  const out: CodeToken[] = [];
  const pattern = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}[\],:]/g;
  let lastIndex = 0;
  for (const match of code.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > lastIndex) pushToken(out, "plain", code.slice(lastIndex, start));
    const [full, quoted, colon, literal] = match;
    if (quoted !== undefined) {
      if (colon !== undefined) {
        pushToken(out, "key", quoted);
        const ws = colon.slice(0, -1);
        if (ws) pushToken(out, "plain", ws);
        pushToken(out, "punct", ":");
      } else {
        pushToken(out, "string", quoted);
      }
    } else if (literal !== undefined) {
      pushToken(out, "boolean", literal);
    } else if (/^[{}\[\],:]$/.test(full)) {
      pushToken(out, "punct", full);
    } else {
      pushToken(out, "number", full);
    }
    lastIndex = start + full.length;
  }
  if (lastIndex < code.length) pushToken(out, "plain", code.slice(lastIndex));
  return out;
}

function tokenizeSql(code: string): CodeToken[] {
  const out: CodeToken[] = [];
  const pattern = /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|\\.|[^'\\])*'|"(?:""|\\.|[^"\\])*"|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|[(),;.*=<>!+-/]+/g;
  let lastIndex = 0;
  for (const match of code.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > lastIndex) pushToken(out, "plain", code.slice(lastIndex, start));
    const full = match[0];
    if (full.startsWith("--") || full.startsWith("/*")) {
      pushToken(out, "comment", full);
    } else if (full.startsWith("'") || full.startsWith('"')) {
      pushToken(out, "string", full);
    } else if (/^\d/.test(full)) {
      pushToken(out, "number", full);
    } else if (/^[A-Za-z_]/.test(full)) {
      const upper = full.toUpperCase();
      if (upper === "TRUE" || upper === "FALSE" || upper === "NULL") pushToken(out, "boolean", full);
      else if (sqlKeywords.has(upper)) pushToken(out, "keyword", full);
      else pushToken(out, "plain", full);
    } else {
      pushToken(out, "punct", full);
    }
    lastIndex = start + full.length;
  }
  if (lastIndex < code.length) pushToken(out, "plain", code.slice(lastIndex));
  return out;
}

function tokenizeValueScalar(raw: string, out: CodeToken[]) {
  const lead = raw.match(/^\s*/)?.[0] ?? "";
  const rest = raw.slice(lead.length);
  if (lead) pushToken(out, "plain", lead);
  if (!rest) return;
  if (rest.startsWith("#")) {
    pushToken(out, "comment", rest);
    return;
  }
  if ((rest.startsWith('"') && rest.endsWith('"')) || (rest.startsWith("'") && rest.endsWith("'"))) {
    pushToken(out, "string", rest);
    return;
  }
  if (/^(?:true|false|null|~)$/i.test(rest)) {
    pushToken(out, "boolean", rest);
    return;
  }
  if (/^[+-]?\d[\d_]*(?:\.[\d_]+)?(?:[eE][+-]?\d+)?$/.test(rest)) {
    pushToken(out, "number", rest);
    return;
  }
  if (rest.startsWith("[") || rest.startsWith("{")) {
    for (const token of tokenizeJson(rest)) pushToken(out, token.kind, token.value);
    return;
  }
  pushToken(out, "string", rest);
}

function tokenizeYamlOrToml(code: string, lang: "yaml" | "toml"): CodeToken[] {
  const out: CodeToken[] = [];
  const lines = code.split("\n");
  lines.forEach((line, idx) => {
    if (idx > 0) pushToken(out, "plain", "\n");
    const trimmed = line.trim();
    if (!trimmed) {
      pushToken(out, "plain", line);
      return;
    }
    if (trimmed.startsWith("#")) {
      pushToken(out, "comment", line);
      return;
    }
    if (lang === "toml" && /^\s*\[{1,2}[^\]]+\]{1,2}\s*$/.test(line)) {
      pushToken(out, "keyword", line);
      return;
    }
    const sepRegex = lang === "yaml" ? /^(\s*(?:-\s+)?)([^:#\n]+?)(:)(\s*)(.*)$/ : /^(\s*)([^=#\n]+?)(\s*=\s*)(.*)$/;
    const match = line.match(sepRegex);
    if (match) {
      if (lang === "yaml") {
        const [, prefix, key, colon, space, value] = match;
        if (prefix) pushToken(out, prefix.includes("-") ? "punct" : "plain", prefix);
        pushToken(out, "key", key);
        pushToken(out, "punct", colon);
        if (space) pushToken(out, "plain", space);
        if (value) tokenizeValueScalar(value, out);
      } else {
        const [, prefix, key, eq, value] = match;
        if (prefix) pushToken(out, "plain", prefix);
        pushToken(out, "key", key);
        pushToken(out, "punct", eq);
        if (value) tokenizeValueScalar(value, out);
      }
      return;
    }
    const listMatch = lang === "yaml" ? line.match(/^(\s*-\s+)(.*)$/) : null;
    if (listMatch) {
      pushToken(out, "punct", listMatch[1]);
      tokenizeValueScalar(listMatch[2], out);
      return;
    }
    pushToken(out, "plain", line);
  });
  return out;
}

function tokenizeHtml(code: string): CodeToken[] {
  const out: CodeToken[] = [];
  const pattern = /<!--[\s\S]*?-->|<\/?[A-Za-z][A-Za-z0-9:-]*|\s+[A-Za-z_:][A-Za-z0-9_.:-]*=(?:"[^"]*"|'[^']*')|\/?>/g;
  let lastIndex = 0;
  for (const match of code.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > lastIndex) pushToken(out, "plain", code.slice(lastIndex, start));
    const full = match[0];
    if (full.startsWith("<!--")) {
      pushToken(out, "comment", full);
    } else if (full.startsWith("<")) {
      pushToken(out, "tag", full);
    } else if (full === ">" || full === "/>") {
      pushToken(out, "tag", full);
    } else {
      const eq = full.indexOf("=");
      pushToken(out, "attr", full.slice(0, eq));
      pushToken(out, "punct", "=");
      pushToken(out, "string", full.slice(eq + 1));
    }
    lastIndex = start + full.length;
  }
  if (lastIndex < code.length) pushToken(out, "plain", code.slice(lastIndex));
  return out;
}

export function tokenizeCode(code: string, language: CodeLanguage): CodeToken[] {
  if (!code || language === "plain" || code.length > MAX_HIGHLIGHT_CHARS) {
    return code ? [{ kind: "plain", value: code }] : [];
  }
  if (language === "json") return tokenizeJson(code);
  if (language === "sql") return tokenizeSql(code);
  if (language === "yaml" || language === "toml") return tokenizeYamlOrToml(code, language);
  return tokenizeHtml(code);
}

export function splitTokensByLine(tokens: CodeToken[]): CodeToken[][] {
  const lines: CodeToken[][] = [[]];
  for (const token of tokens) {
    if (!token.value.includes("\n")) {
      lines[lines.length - 1].push(token);
      continue;
    }
    const parts = token.value.split("\n");
    parts.forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part) lines[lines.length - 1].push({ kind: token.kind, value: part });
    });
  }
  return lines;
}
