export type SqlCase = "upper" | "lower";
export type SqlMode = "format" | "minify";

export type SqlOptions = {
  indent: number;
  keywordCase: SqlCase;
};

type TokenKind = "word" | "string" | "comment" | "punct" | "op";
type Token = { kind: TokenKind; value: string };

const keywords = new Set([
  "SELECT", "DISTINCT", "FROM", "WHERE", "AND", "OR", "NOT", "IN", "IS", "NULL", "AS",
  "JOIN", "INNER", "LEFT", "RIGHT", "FULL", "OUTER", "CROSS", "ON", "USING",
  "GROUP", "BY", "HAVING", "ORDER", "ASC", "DESC", "LIMIT", "OFFSET",
  "UNION", "ALL", "INTERSECT", "EXCEPT", "WITH", "RECURSIVE",
  "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE",
  "CREATE", "TABLE", "VIEW", "INDEX", "IF", "EXISTS", "ALTER", "DROP",
  "PRIMARY", "KEY", "FOREIGN", "REFERENCES", "DEFAULT", "CONSTRAINT", "UNIQUE",
  "CASE", "WHEN", "THEN", "ELSE", "END", "BETWEEN", "LIKE", "ILIKE", "CAST",
  "TRUE", "FALSE", "RETURNING", "OVER", "PARTITION",
]);

const multiWordClauses = [
  "LEFT OUTER JOIN",
  "RIGHT OUTER JOIN",
  "FULL OUTER JOIN",
  "LEFT JOIN",
  "RIGHT JOIN",
  "INNER JOIN",
  "FULL JOIN",
  "CROSS JOIN",
  "GROUP BY",
  "ORDER BY",
  "UNION ALL",
  "INSERT INTO",
  "DELETE FROM",
  "CREATE TABLE",
  "CREATE VIEW",
  "CREATE INDEX",
  "ALTER TABLE",
  "DROP TABLE",
];

const topClauses = new Set([
  "SELECT", "FROM", "WHERE", "JOIN", "INNER JOIN", "LEFT JOIN", "RIGHT JOIN",
  "FULL JOIN", "CROSS JOIN", "LEFT OUTER JOIN", "RIGHT OUTER JOIN", "FULL OUTER JOIN",
  "GROUP BY", "HAVING", "ORDER BY", "LIMIT", "OFFSET", "UNION", "UNION ALL",
  "INTERSECT", "EXCEPT", "WITH", "INSERT INTO", "VALUES", "UPDATE", "SET",
  "DELETE FROM", "RETURNING", "CREATE TABLE", "CREATE VIEW", "ALTER TABLE", "DROP TABLE",
]);

const indentClauses = new Set(["SELECT", "SET", "GROUP BY", "ORDER BY"]);
const breakBeforeSub = new Set(["AND", "OR", "ON", "WHEN", "ELSE"]);

export const sampleSql = `select u.id, u.name, count(o.id) as total_orders, sum(o.amount) as revenue from users u left join orders o on o.user_id = u.id where u.active = true and o.created_at >= '2026-01-01' group by u.id, u.name having sum(o.amount) > 500 order by revenue desc limit 25;`;

function tokenize(sql: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === "-" && sql[i + 1] === "-") {
      let end = sql.indexOf("\n", i + 2);
      if (end === -1) end = sql.length;
      tokens.push({ kind: "comment", value: sql.slice(i, end).trimEnd() });
      i = end;
      continue;
    }
    if (ch === "/" && sql[i + 1] === "*") {
      let end = sql.indexOf("*/", i + 2);
      end = end === -1 ? sql.length : end + 2;
      tokens.push({ kind: "comment", value: sql.slice(i, end) });
      i = end;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      const quote = ch;
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === "\\" && j + 1 < sql.length) {
          j += 2;
          continue;
        }
        if (sql[j] === quote) {
          if (sql[j + 1] === quote) {
            j += 2;
            continue;
          }
          j += 1;
          break;
        }
        j += 1;
      }
      tokens.push({ kind: "string", value: sql.slice(i, j) });
      i = j;
      continue;
    }
    if (/[(),;.]/.test(ch)) {
      tokens.push({ kind: "punct", value: ch });
      i += 1;
      continue;
    }
    if (/[=<>!+\-*/|:%]/.test(ch)) {
      const two = sql.slice(i, i + 2);
      if (["<>", "!=", "<=", ">=", "||", "::", "->>", "->"].includes(two)) {
        tokens.push({ kind: "op", value: two });
        i += 2;
      } else {
        tokens.push({ kind: "op", value: ch });
        i += 1;
      }
      continue;
    }
    let j = i;
    while (j < sql.length && !/[\s(),;.=<>!+\-*/|:%'"`]/.test(sql[j])) j += 1;
    tokens.push({ kind: "word", value: sql.slice(i, j) });
    i = j;
  }
  return tokens;
}

function formatKeyword(word: string, keywordCase: SqlCase) {
  return keywordCase === "upper" ? word.toUpperCase() : word.toLowerCase();
}

function matchMultiClause(tokens: Token[], index: number): { clause: string; consumed: number } | null {
  if (tokens[index]?.kind !== "word") return null;
  for (const clause of multiWordClauses) {
    const parts = clause.split(" ");
    if (index + parts.length > tokens.length) continue;
    let ok = true;
    for (let k = 0; k < parts.length; k += 1) {
      if (tokens[index + k].kind !== "word" || tokens[index + k].value.toUpperCase() !== parts[k]) {
        ok = false;
        break;
      }
    }
    if (ok) return { clause, consumed: parts.length };
  }
  return null;
}

export function formatSql(sql: string, options: SqlOptions = { indent: 2, keywordCase: "upper" }): string {
  const tokens = tokenize(sql);
  if (tokens.length === 0) return "";

  const unit = " ".repeat(Math.max(1, options.indent));
  const out: string[] = [];
  let depth = 0;
  let inListClause = false;
  let prev: Token | null = null;

  const nl = (extraIndent = 0) => `\n${unit.repeat(Math.max(0, depth + extraIndent))}`;
  const needSpace = (curr: Token, previous: Token | null) => {
    if (!previous) return false;
    if (previous.value === "(" || previous.value === ".") return false;
    if (curr.value === ")" || curr.value === "," || curr.value === ";" || curr.value === ".") return false;
    if (curr.value === "(" && previous.kind === "word" && !keywords.has(previous.value.toUpperCase())) return false;
    return true;
  };

  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];

    if (token.kind === "comment") {
      if (out.length > 0 && !out[out.length - 1].endsWith("\n")) out.push(nl());
      out.push(token.value);
      out.push(nl());
      prev = null;
      i += 1;
      continue;
    }

    const multi = matchMultiClause(tokens, i);
    if (multi && topClauses.has(multi.clause)) {
      inListClause = indentClauses.has(multi.clause);
      if (out.length > 0) out.push(nl());
      out.push(formatKeyword(multi.clause, options.keywordCase));
      if (inListClause) out.push(nl(1));
      prev = inListClause ? null : { kind: "word", value: multi.clause };
      i += multi.consumed;
      continue;
    }

    if (token.kind === "word") {
      const upper = token.value.toUpperCase();
      if (topClauses.has(upper)) {
        inListClause = indentClauses.has(upper);
        if (out.length > 0) out.push(nl());
        out.push(formatKeyword(upper, options.keywordCase));
        if (inListClause) out.push(nl(1));
        prev = inListClause ? null : { kind: "word", value: upper };
        i += 1;
        continue;
      }
      if (breakBeforeSub.has(upper)) {
        out.push(nl(1));
        out.push(formatKeyword(upper, options.keywordCase));
        prev = { kind: "word", value: upper };
        i += 1;
        continue;
      }
      const rendered = keywords.has(upper) ? formatKeyword(upper, options.keywordCase) : token.value;
      if (needSpace(token, prev)) out.push(" ");
      out.push(rendered);
      prev = { kind: "word", value: rendered };
      i += 1;
      continue;
    }

    if (token.value === ",") {
      out.push(",");
      if (inListClause && depth === 0) {
        out.push(nl(1));
        prev = null;
      } else {
        prev = token;
      }
      i += 1;
      continue;
    }

    if (token.value === ";") {
      out.push(";");
      inListClause = false;
      if (i + 1 < tokens.length) out.push("\n\n");
      prev = null;
      i += 1;
      continue;
    }

    if (token.value === "(") {
      if (needSpace(token, prev)) out.push(" ");
      out.push("(");
      const nextWord = tokens[i + 1]?.kind === "word" ? tokens[i + 1].value.toUpperCase() : "";
      if (nextWord === "SELECT" || nextWord === "WITH") {
        depth += 1;
        out.push(nl());
        prev = null;
      } else {
        prev = token;
      }
      i += 1;
      continue;
    }

    if (token.value === ")") {
      if (depth > 0 && inListClause === false) {
        depth = Math.max(0, depth - 1);
      }
      out.push(")");
      prev = token;
      i += 1;
      continue;
    }

    if (needSpace(token, prev)) out.push(" ");
    out.push(token.value);
    prev = token;
    i += 1;
  }

  return out
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function minifySql(sql: string, keywordCase: SqlCase = "upper"): string {
  const tokens = tokenize(sql).filter((token) => token.kind !== "comment");
  const out: string[] = [];
  let prev: Token | null = null;
  for (const token of tokens) {
    const value = token.kind === "word" && keywords.has(token.value.toUpperCase())
      ? formatKeyword(token.value, keywordCase)
      : token.value;
    const noSpaceBefore =
      !prev ||
      prev.value === "(" ||
      prev.value === "." ||
      token.value === ")" ||
      token.value === "," ||
      token.value === ";" ||
      token.value === "." ||
      (token.value === "(" && prev.kind === "word" && !keywords.has(prev.value.toUpperCase()));
    if (!noSpaceBefore) out.push(" ");
    out.push(value);
    prev = { kind: token.kind, value };
  }
  return out.join("").trim();
}
