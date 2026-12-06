import { compact, type InvalidDocument } from "~/lib/documents";

export type RfcResult =
  | { valid: true; rfc: string; kind: "person" | "company"; date: string }
  | { valid: true; rfc: string; kind: "general" | "foreign" }
  | InvalidDocument;

const generic = new Map<string, "general" | "foreign">([
  ["XAXX010101000", "general"],
  ["XEXX010101000", "foreign"],
]);

const values = "0123456789ABCDEFGHIJKLMN&OPQRSTUVWXYZ Ñ";

export function rfcCheckDigit(base: string) {
  const sum = [...base.padStart(12, " ")].reduce((total, char, index) => total + values.indexOf(char) * (13 - index), 0);
  const remainder = sum % 11;
  return remainder === 0 ? "0" : remainder === 1 ? "A" : String(11 - remainder);
}

function isoDay(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function realDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  const exists = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return exists ? date.toISOString().slice(0, 10) : null;
}

function rfcDate(digits: string, today: Date) {
  const year = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const day = Number(digits.slice(4, 6));
  const recent = realDate(2000 + year, month, day);
  if (recent && recent <= isoDay(today)) return recent;
  return realDate(1900 + year, month, day);
}

export function checkRfc(input: string, today = new Date()): RfcResult {
  const rfc = compact(input);
  if (!/^[A-Z0-9&Ñ]+$/.test(rfc)) return { valid: false, problem: "characters" };
  if (rfc.length !== 12 && rfc.length !== 13) return { valid: false, problem: "length" };
  const kind = generic.get(rfc);
  if (kind) return { valid: true, rfc, kind };
  const letters = rfc.length - 9;
  if (!new RegExp(`^[A-Z&Ñ]{${letters}}\\d{6}[A-Z0-9]{2}[0-9A]$`).test(rfc)) {
    const shortPerson = letters === 3 && /^[A-Z&Ñ]{4}\d{6}/.test(rfc);
    return { valid: false, problem: shortPerson ? "length" : "format" };
  }
  const date = rfcDate(rfc.slice(letters, letters + 6), today);
  if (!date) return { valid: false, problem: "date" };
  if (rfcCheckDigit(rfc.slice(0, -1)) !== rfc.slice(-1)) return { valid: false, problem: "checkDigit" };
  return { valid: true, rfc, kind: letters === 4 ? "person" : "company", date };
}
