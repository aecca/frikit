import { useLanguagesValue } from "./browser";
import type { Lang } from "./paths";

const fallbackLocale: Record<Lang, string> = { es: "es-419", pt: "pt-BR", en: "en-US" };

export function numberLocale(lang: Lang) {
  if (typeof navigator === "undefined") return fallbackLocale[lang];
  return navigator.languages.find((locale) => locale.split("-")[0] === lang) ?? fallbackLocale[lang];
}

export function useNumberLocale(lang: Lang) {
  return useLanguagesValue(() => numberLocale(lang), fallbackLocale[lang]);
}

export function formatNumber(value: number, locale: string, maximumFractionDigits = 2) {
  return value.toLocaleString(locale, { maximumFractionDigits });
}

function decimalSeparator(locale: string) {
  return new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === "decimal")?.value ?? ".";
}

export function parseNumber(text: string, locale: string): number | null {
  const compact = text.trim().replace(/[\s  ]/g, "").replace(/^\+/, "");
  if (!compact) return null;
  const commas = compact.split(",").length - 1;
  const dots = compact.split(".").length - 1;
  let normalized = compact;
  if (commas > 0 && dots > 0) {
    const decimal = compact.lastIndexOf(",") > compact.lastIndexOf(".") ? "," : ".";
    const group = decimal === "," ? "." : ",";
    normalized = compact.split(group).join("").replace(decimal, ".");
  } else if (commas + dots > 1) {
    normalized = compact.replace(/[.,]/g, "");
  } else if (commas + dots === 1) {
    const separator = commas ? "," : ".";
    const integerPart = compact.slice(0, compact.indexOf(separator)).replace(/^-/, "");
    const digitsAfter = compact.length - compact.indexOf(separator) - 1;
    const isGroup = separator !== decimalSeparator(locale) && digitsAfter === 3 && /^[1-9]\d{0,2}$/.test(integerPart);
    normalized = isGroup ? compact.replace(separator, "") : compact.replace(separator, ".");
  }
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(normalized)) return null;
  return Number(normalized);
}

type Mark = "." | ",";

type Token =
  | { kind: "plain"; value: number }
  | { kind: "decimal"; value: number; mark: Mark }
  | { kind: "grouped"; value: number; mark: Mark }
  | { kind: "either"; mark: Mark; asDecimal: number; asGroup: number };

export type NumberCell = { text: string; value: number | null };

export type NumberRow = { line: number; cells: NumberCell[] };

export type NumberListOptions = { amounts?: boolean; columns?: number };

const currencySigns = /(?:[A-Z]{1,3})?\$|S\/\.?|[€£¥₲₡₱%]|\bBs\.?(?=[\s\d])/g;

function finite(value: number) {
  return Number.isFinite(value) ? value : null;
}

function signed(token: Token, sign: number): Token {
  if (token.kind === "either") return { ...token, asDecimal: sign * token.asDecimal || 0, asGroup: sign * token.asGroup || 0 };
  return { ...token, value: sign * token.value || 0 };
}

function readToken(text: string): Token | null {
  let body = text.trim();
  let sign = 1;
  if (body.startsWith("(") && body.endsWith(")")) {
    sign = -1;
    body = body.slice(1, -1).trim();
  }
  if (body.startsWith("-") || body.startsWith("+")) {
    if (body.startsWith("-")) sign = -sign;
    body = body.slice(1);
  }
  body = body.replace(/[\u00a0\u202f\u2009']/g, "_");
  const token = unsignedToken(body);
  if (!token) return null;
  const values = token.kind === "either" ? [token.asDecimal, token.asGroup] : [token.value];
  return values.every((value) => finite(value) !== null) ? signed(token, sign) : null;
}

function unsignedToken(body: string): Token | null {
  if (/^\d+$/.test(body)) return { kind: "plain", value: Number(body) };
  if (/^\d{1,3}(_\d{3})+$/.test(body)) return { kind: "plain", value: Number(body.replaceAll("_", "")) };
  const science = /^(\d+)(?:([.,])(\d+))?[eE]([-+]?\d+)$/.exec(body);
  if (science) {
    const [, whole, mark, fraction, exponent] = science;
    const value = Number(`${whole}.${fraction ?? "0"}e${exponent}`);
    return mark ? { kind: "decimal", value, mark: mark as Mark } : { kind: "plain", value };
  }
  const single = /^(\d*)([.,])(\d+)$/.exec(body);
  if (single) {
    const [, whole, mark, fraction] = single;
    const asDecimal = Number(`${whole || "0"}.${fraction}`);
    if (fraction.length === 3 && /^[1-9]\d{0,2}$/.test(whole)) {
      return { kind: "either", mark: mark as Mark, asDecimal, asGroup: Number(whole + fraction) };
    }
    return { kind: "decimal", value: asDecimal, mark: mark as Mark };
  }
  const grouped = /^\d{1,3}(?:([.,_])\d{3})(?:\1\d{3})+$/.exec(body);
  if (grouped) {
    const value = Number(body.replace(/[.,_]/g, ""));
    return grouped[1] === "_" ? { kind: "plain", value } : { kind: "grouped", value, mark: grouped[1] as Mark };
  }
  const mixed = /^(\d{1,3}(?:([.,_])\d{3})(?:\2\d{3})*)([.,])(\d+)$/.exec(body);
  if (mixed && mixed[2] !== mixed[3]) {
    const [, whole, , mark, fraction] = mixed;
    return { kind: "decimal", value: Number(`${whole.replace(/[.,_]/g, "")}.${fraction}`), mark: mark as Mark };
  }
  return null;
}

function piecesOf(line: string) {
  const cleaned = line
    .replace(/\u2212/g, "-")
    .replace(currencySigns, " ")
    .replace(/(^|[ \t;(])([-+])[ \t]+(?=[\d.,(])/g, "$1$2");
  return cleaned
    .split(/[ \t;]+/)
    .map((piece) => piece.replace(/^,+|,+$/g, ""))
    .filter(Boolean)
    .flatMap((piece) => (readToken(piece) || !piece.includes(",") ? [piece] : piece.split(",").filter(Boolean)));
}

function fitColumns(pieces: string[], columns: number) {
  if (pieces.length >= columns) return pieces;
  const split = pieces.flatMap((piece) => (piece.includes(",") ? piece.split(",").filter(Boolean) : [piece]));
  return split.length === columns && split.every((piece) => readToken(piece)) ? split : pieces;
}

function decimalEvidence(tokens: (Token | null)[]): Mark | null {
  const marks = new Set<Mark>();
  for (const token of tokens) {
    if (token?.kind === "decimal") marks.add(token.mark);
    if (token?.kind === "grouped") marks.add(token.mark === "." ? "," : ".");
  }
  return marks.size === 1 ? [...marks][0] : null;
}

function valueOf(token: Token | null, decimal: Mark | null) {
  if (!token) return null;
  if (token.kind !== "either") return token.value;
  return token.mark === decimal ? token.asDecimal : token.asGroup;
}

export function parseNumberRows(text: string, locale: string, options: NumberListOptions = {}): NumberRow[] {
  const lines = text
    .replace(/\r/g, "")
    .split("\n")
    .map((line, index) => ({ line: index + 1, pieces: piecesOf(line) }))
    .filter((row) => row.pieces.length > 0);
  if (lines.length > 1 && !/\d/.test(lines[0].pieces.join(""))) lines.shift();
  const rows = lines.map((row) => ({ line: row.line, pieces: options.columns ? fitColumns(row.pieces, options.columns) : row.pieces }));
  const tokens = rows.map((row) => row.pieces.map(readToken));
  const local: Mark = decimalSeparator(locale) === "," ? "," : ".";
  const decimal = decimalEvidence(tokens.flat()) ?? (options.amounts ? null : local);
  return rows.map((row, r) => ({
    line: row.line,
    cells: row.pieces.map((text, c) => ({ text, value: valueOf(tokens[r][c], decimal) })),
  }));
}

export function parseNumberList(text: string, locale: string, options: NumberListOptions = {}) {
  const cells = parseNumberRows(text, locale, options).flatMap((row) => row.cells);
  return {
    values: cells.flatMap((cell) => (cell.value === null ? [] : [cell.value])),
    invalid: cells.flatMap((cell) => (cell.value === null ? [cell.text] : [])),
  };
}
