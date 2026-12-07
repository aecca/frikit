import { parseNumber } from "~/lib/numbers";
import type { ColumnKind } from "~/lib/xlsx";

type Separator = "." | ",";

type Amount = { body: string; negative: boolean; money: boolean };

type Plan = { kind: ColumnKind; decimal: Separator | null; dayFirst: boolean };

const currencies =
  "S\\/\\.?|US\\$|U\\$S|R\\$|\\$|€|£|USD|PEN|EUR|BRL|MXN|COP|CLP|ARS|UYU|PYG|BOB|GTQ|CRC|DOP|HNL|NIO|PAB|VES|GBP";
const leadingCurrency = new RegExp(`^(?:${currencies})\\s*`);
const trailingCurrency = new RegExp(`\\s*(?:${currencies})$`);
const minus = /^[-−–]\s*/;
const trailingMinus = /\s*[-−]$/;
const bodyShape = /^\d[\d.,'’ ]*$/;
const spacedGroups = /^\d{1,3}(?:[ '’]\d{3})+(?:[.,]\d+)?$/;
const emptyMarks = /^[-–—_=]+$/;
const symbols = /^(?:S\/\.?|US\$|U\$S|R\$|\$|€|£)$/;

const months = [
  ["ene", "enero", "jan", "janeiro", "january"],
  ["feb", "febrero", "fev", "fevereiro", "february"],
  ["mar", "marzo", "março", "marco", "march"],
  ["abr", "abril", "apr", "april"],
  ["may", "mayo", "mai", "maio"],
  ["jun", "junio", "junho", "june"],
  ["jul", "julio", "julho", "july"],
  ["ago", "agosto", "aug", "august"],
  ["sep", "sept", "set", "septiembre", "setiembre", "setembro", "september"],
  ["oct", "octubre", "out", "outubro", "october"],
  ["nov", "noviembre", "novembro", "november"],
  ["dic", "diciembre", "dez", "dezembro", "dec", "december"],
];

const monthNames = new Map(months.flatMap((names, index) => names.map((name) => [name, index + 1] as const)));

const numericDate = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/;
const isoDate = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/;
const fillers = new Set(["de", "del", "of"]);

function clean(text: string) {
  return text.replace(/[    ]/g, " ").replace(/\s+/g, " ").trim();
}

function amountOf(text: string): Amount | null {
  let rest = clean(text);
  let negative = false;
  let money = false;
  for (let round = 0; round < 4; round += 1) {
    const before = rest;
    if (/^\(.*\)$/.test(rest)) {
      negative = !negative;
      rest = rest.slice(1, -1).trim();
    }
    if (minus.test(rest)) {
      negative = !negative;
      rest = rest.replace(minus, "");
    } else if (rest.startsWith("+")) rest = rest.slice(1).trim();
    if (trailingMinus.test(rest) && /\d\s*[-−]$/.test(rest)) {
      negative = !negative;
      rest = rest.replace(trailingMinus, "");
    }
    if (leadingCurrency.test(rest)) {
      money = true;
      rest = rest.replace(leadingCurrency, "");
    }
    if (trailingCurrency.test(rest)) {
      money = true;
      rest = rest.replace(trailingCurrency, "");
    }
    if (rest === before) break;
  }
  if (!bodyShape.test(rest) || /[.,' ]$/.test(rest)) return null;
  return { body: rest, negative, money };
}

function grouped(integer: string, group: string) {
  const parts = integer.split(group);
  return parts.length > 1 && /^\d{1,3}$/.test(parts[0]) && parts.slice(1).every((part) => /^\d{3}$/.test(part));
}

function voteOf(body: string): Separator | null {
  if (/[ '’]/.test(body) && !spacedGroups.test(body)) return null;
  const plain = body.replace(/[ '’]/g, "");
  const dots = plain.split(".").length - 1;
  const commas = plain.split(",").length - 1;
  if (dots > 0 && commas > 0) return plain.lastIndexOf(",") > plain.lastIndexOf(".") ? "," : ".";
  if (dots + commas === 0) return null;
  const separator = dots > 0 ? "." : ",";
  const other = separator === "." ? "," : ".";
  if (dots + commas > 1) return other;
  const [integer, fraction] = plain.split(separator);
  if (fraction.length !== 3 || integer.length > 3 || integer.startsWith("0")) return separator;
  return null;
}

function normalize(body: string, decimal: Separator) {
  const cut = body.lastIndexOf(decimal);
  const integer = cut >= 0 ? body.slice(0, cut) : body;
  const fraction = cut >= 0 ? body.slice(cut + 1) : "";
  if (cut >= 0 && !/^\d+$/.test(fraction)) return null;
  const marks = [...new Set(integer.replace(/\d/g, ""))];
  if (marks.length > 1 || marks[0] === decimal) return null;
  if (marks.length === 1 && !grouped(integer, marks[0])) return null;
  const digits = marks.length === 1 ? integer.split(marks[0]).join("") : integer;
  return fraction ? `${digits}.${fraction}` : digits;
}

function amountValue(amount: Amount, decimal: Separator | null, locale: string) {
  const sign = amount.negative ? "-" : "";
  if (decimal === null) return parseNumber(`${sign}${amount.body.replace(/[ '’]/g, "")}`, locale);
  const normalized = normalize(amount.body, decimal);
  return normalized === null ? null : parseNumber(`${sign}${normalized}`, "en-US");
}

function decimalsOf(amount: Amount, decimal: Separator | null) {
  if (decimal === null) return -1;
  const plain = amount.body.replace(/[ '’]/g, "");
  const cut = plain.lastIndexOf(decimal);
  return cut >= 0 ? plain.length - cut - 1 : 0;
}

function identifier(amount: Amount) {
  if (amount.money || amount.negative || !/^\d+$/.test(amount.body)) return false;
  return (amount.body.length > 1 && amount.body.startsWith("0")) || amount.body.length >= 11;
}

type DateParts = { first: number; second: number; year: number; named: boolean; iso: boolean };

function fullYear(text: string) {
  const year = Number(text);
  if (text.length === 4) return year;
  return year < 30 ? 2000 + year : 1900 + year;
}

function namedParts(value: string): DateParts | null {
  const tokens = value
    .toLowerCase()
    .replace(/[,./-]/g, " ")
    .split(" ")
    .filter((token) => token && !fillers.has(token));
  if (tokens.length !== 3) return null;
  const [a, b, c] = tokens;
  const day = /^\d{1,2}$/;
  if (day.test(a) && monthNames.has(b) && /^(?:\d{2}|\d{4})$/.test(c)) return { first: Number(a), second: monthNames.get(b) ?? 0, year: fullYear(c), named: true, iso: false };
  if (monthNames.has(a) && day.test(b) && /^\d{4}$/.test(c)) return { first: Number(b), second: monthNames.get(a) ?? 0, year: Number(c), named: true, iso: false };
  return null;
}

function dateParts(text: string): DateParts | null {
  const value = clean(text);
  let match = numericDate.exec(value);
  if (match) return { first: Number(match[1]), second: Number(match[2]), year: fullYear(match[3]), named: false, iso: false };
  match = isoDate.exec(value);
  if (match) return { first: Number(match[3]), second: Number(match[2]), year: Number(match[1]), named: false, iso: true };
  return /\p{L}/u.test(value) ? namedParts(value) : null;
}

function serial(year: number, month: number, day: number) {
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return Math.round((time - Date.UTC(1899, 11, 30)) / 86400000);
}

function dateSerial(parts: DateParts, dayFirst: boolean) {
  const day = parts.named || parts.iso || dayFirst ? parts.first : parts.second;
  const month = parts.named || parts.iso || dayFirst ? parts.second : parts.first;
  return serial(parts.year, month, day);
}

export function isBlank(text: string) {
  const value = clean(text);
  return value === "" || emptyMarks.test(value);
}

export function cellType(text: string): "blank" | "date" | "amount" | "text" {
  const value = clean(text);
  if (value === "" || emptyMarks.test(value)) return "blank";
  if (dateParts(value)) return "date";
  if (amountOf(value)) return "amount";
  return "text";
}

export function isSymbol(text: string) {
  return symbols.test(clean(text));
}

export function isLabel(text: string) {
  const value = clean(text);
  return /\p{L}/u.test(value) && value.length <= 60 && cellType(value) === "text";
}

export function documentDecimal(cells: string[]): Separator | null {
  let dot = 0;
  let comma = 0;
  for (const cell of cells) {
    const amount = amountOf(cell);
    const vote = amount ? voteOf(amount.body) : null;
    if (vote === ".") dot += 1;
    else if (vote === ",") comma += 1;
  }
  if (dot === 0 && comma === 0) return null;
  return dot >= comma ? "." : ",";
}

export function planColumn(cells: string[], fallback: Separator | null, locale: string): Plan {
  const values = cells.filter((cell) => !isBlank(cell)).map(clean);
  const text: Plan = { kind: "text", decimal: null, dayFirst: true };
  if (values.length === 0) return text;

  const dates = values.map(dateParts);
  if (dates.filter(Boolean).length >= values.length * 0.8) {
    const numeric = dates.filter((parts): parts is DateParts => parts !== null && !parts.named && !parts.iso);
    const dayFirst = numeric.some((parts) => parts.first > 12) || (!numeric.some((parts) => parts.second > 12) && locale !== "en-US");
    const valid = dates.filter((parts) => parts !== null && dateSerial(parts, dayFirst) !== null).length;
    if (valid >= values.length * 0.8) return { kind: "date", decimal: null, dayFirst };
  }

  const amounts = values.map(amountOf);
  if (amounts.some((amount) => amount !== null && identifier(amount))) return text;
  let dot = 0;
  let comma = 0;
  for (const amount of amounts) {
    const vote = amount ? voteOf(amount.body) : null;
    if (vote === ".") dot += 1;
    else if (vote === ",") comma += 1;
  }
  const decimal: Separator | null = dot > comma ? "." : comma > dot ? "," : fallback;
  const parsed = amounts.filter((amount): amount is Amount => amount !== null && amountValue(amount, decimal, locale) !== null);
  if (parsed.length < values.length * 0.8) return text;
  const money = parsed.some((amount) => amount.money) || (decimal !== null && parsed.every((amount) => decimalsOf(amount, decimal) === 2));
  return { kind: money ? "money" : "number", decimal, dayFirst: true };
}

export function cellValue(text: string, plan: Plan, locale: string): string | number | undefined {
  const value = clean(text);
  if (!value) return undefined;
  if (plan.kind === "date") {
    const parts = dateParts(value);
    const day = parts ? dateSerial(parts, plan.dayFirst) : null;
    return day ?? value;
  }
  if (plan.kind === "number" || plan.kind === "money") {
    const amount = amountOf(value);
    const number = amount ? amountValue(amount, plan.decimal, locale) : null;
    return number ?? value;
  }
  return value;
}

export function isoDay(serialDay: number) {
  return new Date(Date.UTC(1899, 11, 30) + serialDay * 86400000).toISOString().slice(0, 10);
}
