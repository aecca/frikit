import { type Amount, type Decimal, parseAmount } from "./numbers";
import type { Moment } from "./xlsx";

export type DateOrder = "dmy" | "mdy" | "ymd";

export type DateParts = Moment & { time: boolean; seconds: boolean; order: DateOrder };

export type ColumnHints = { decimal: Decimal; dayFirst: boolean };

export type ColumnType = {
  kind: "number" | "date" | "text";
  decimal: Decimal;
  dayFirst: boolean;
  integer: boolean;
  grouped: boolean;
  time: boolean;
};

export type CellValue = { type: "number"; amount: Amount } | { type: "date"; parts: DateParts };

const placeholders = new Set(["-", "–", "—", "n/a", "#n/a", "na", "null", "s/d", "n/d"]);

export function isBlankCell(text: string) {
  const trimmed = text.trim();
  return trimmed === "" || placeholders.has(trimmed.toLowerCase());
}

export function dayFirst(locale: string) {
  const parts = new Intl.DateTimeFormat(locale, { day: "numeric", month: "numeric", year: "numeric" }).formatToParts(new Date(2026, 2, 15));
  return parts.findIndex((part) => part.type === "day") < parts.findIndex((part) => part.type === "month");
}

const yearFirst = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d{1,9})?)?)?$/;
const dayOrMonthFirst = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([ap])\.?\s?m\.?)?)?$/i;

function daysIn(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function build(year: number, month: number, day: number, clock: (string | undefined)[], order: DateOrder): DateParts | null {
  const [hourText, minuteText, secondText, period] = clock;
  let hour = Number(hourText ?? 0);
  const minute = Number(minuteText ?? 0);
  const second = Number(secondText ?? 0);
  if (period) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (period.toLowerCase() === "p" ? 12 : 0);
  }
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > daysIn(year, month)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  return { year, month, day, hour, minute, second, time: hourText !== undefined, seconds: secondText !== undefined, order };
}

function fullYear(text: string) {
  const year = Number(text);
  if (text.length === 4) return year;
  return year < 30 ? 2000 + year : 1900 + year;
}

export function parseDate(text: string, dayFirstOrder: boolean): DateParts | null {
  const trimmed = text.trim();
  if (trimmed.length < 6 || trimmed.length > 32) return null;
  const iso = yearFirst.exec(trimmed);
  if (iso) return build(Number(iso[1]), Number(iso[3]), Number(iso[4]), [iso[5], iso[6], iso[7]], "ymd");
  const short = dayOrMonthFirst.exec(trimmed);
  if (!short || (short[2] === "." && short[4].length !== 4)) return null;
  const first = Number(short[1]);
  const second = Number(short[3]);
  const year = fullYear(short[4]);
  const clock = [short[5], short[6], short[7], short[8]];
  return dayFirstOrder ? build(year, second, first, clock, "dmy") : build(year, first, second, clock, "mdy");
}

function dateOrders(text: string) {
  const dmy = parseDate(text, true);
  const mdy = parseDate(text, false);
  return { dmy: dmy?.order === "dmy", mdy: mdy?.order === "mdy", ymd: dmy?.order === "ymd" };
}

export function inferColumn(cells: Iterable<string>, hints: ColumnHints, limit = 5000): ColumnType {
  const sample: string[] = [];
  for (const text of cells) {
    if (isBlankCell(text)) continue;
    sample.push(text);
    if (sample.length >= limit) break;
  }
  let dotOnly = 0;
  let commaOnly = 0;
  let dmyOnly = 0;
  let mdyOnly = 0;
  let dates = 0;
  for (const text of sample) {
    const dot = parseAmount(text, ".") !== null;
    const comma = parseAmount(text, ",") !== null;
    if (dot && !comma) dotOnly += 1;
    if (comma && !dot) commaOnly += 1;
    if (dot || comma) continue;
    const orders = dateOrders(text);
    if (orders.dmy || orders.mdy || orders.ymd) dates += 1;
    if (orders.dmy && !orders.mdy) dmyOnly += 1;
    if (orders.mdy && !orders.dmy) mdyOnly += 1;
  }
  const decimal: Decimal = dotOnly > commaOnly ? "." : commaOnly > dotOnly ? "," : hints.decimal;
  const firstDay = dmyOnly > mdyOnly ? true : mdyOnly > dmyOnly ? false : hints.dayFirst;
  const column: ColumnType = { kind: "text", decimal, dayFirst: firstDay, integer: true, grouped: false, time: false };
  if (sample.length === 0) return column;
  const amounts = sample.map((text) => parseAmount(text, decimal));
  if (amounts.every((amount) => amount !== null)) {
    column.kind = "number";
    column.integer = amounts.every((amount) => amount !== null && amount.decimals === 0 && !amount.percent && Number.isInteger(amount.value));
    column.grouped = amounts.some((amount) => amount?.grouped);
    return column;
  }
  if (dates === sample.length) {
    const parts = sample.map((text) => parseDate(text, firstDay));
    if (parts.every((part) => part !== null)) {
      column.kind = "date";
      column.time = parts.some((part) => part?.time);
    }
  }
  return column;
}

export function cellValue(text: string, column: Pick<ColumnType, "decimal" | "dayFirst">): CellValue | null {
  if (isBlankCell(text)) return null;
  const amount = parseAmount(text, column.decimal);
  if (amount) return { type: "number", amount };
  const parts = parseDate(text, column.dayFirst);
  return parts ? { type: "date", parts } : null;
}

export function amountFormat(amount: Amount, grouped: boolean) {
  if (amount.scientific) return "0.00E+00";
  const decimals = Math.min(amount.decimals, 10);
  const base = `${grouped ? "#,##0" : "0"}${decimals > 0 ? `.${"0".repeat(decimals)}` : ""}${amount.percent ? "%" : ""}`;
  const quote = (text: string) => (text ? `"${text.replaceAll('"', "")}"` : "");
  const positive = `${quote(amount.prefix)}${base}${quote(amount.suffix)}`;
  return amount.parentheses ? `${positive};(${positive})` : positive;
}

export function dateFormat(parts: DateParts, time = parts.time) {
  const date = parts.order === "ymd" ? "yyyy-mm-dd" : parts.order === "dmy" ? "dd/mm/yyyy" : "mm/dd/yyyy";
  return time ? `${date} hh:mm${parts.seconds ? ":ss" : ""}` : date;
}

export function isoDate(parts: Moment, time: boolean) {
  const pad = (value: number, width = 2) => String(value).padStart(width, "0");
  const date = `${pad(parts.year, 4)}-${pad(parts.month)}-${pad(parts.day)}`;
  return time ? `${date} ${pad(parts.hour)}:${pad(parts.minute)}:${pad(parts.second)}` : date;
}
