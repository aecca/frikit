import { compact, type InvalidDocument } from "~/lib/documents";

export type CiResult = { valid: true; formatted: string } | InvalidDocument;

const weights = [2, 9, 8, 7, 6, 3, 4];

export function ciCheckDigit(body: string) {
  const digits = body.padStart(7, "0");
  const sum = weights.reduce((total, weight, index) => total + weight * Number(digits[index]), 0);
  return (10 - (sum % 10)) % 10;
}

export function formatCi(body: string, digit: number) {
  return `${body.replace(/\B(?=(\d{3})+$)/g, ".")}-${digit}`;
}

export function checkCi(input: string): CiResult {
  const value = compact(input);
  if (!value) return { valid: false, problem: "length" };
  if (!/^\d+$/.test(value)) return { valid: false, problem: "characters" };
  const parts = input.split("-");
  if (parts.length > 2 || (parts.length === 2 && compact(parts[1]).length !== 1)) return { valid: false, problem: "format" };
  const body = value.slice(0, -1).replace(/^0+/, "");
  if (body.length < 1 || body.length > 7) return { valid: false, problem: "length" };
  const digit = Number(value.slice(-1));
  if (ciCheckDigit(body) !== digit) return { valid: false, problem: "checkDigit" };
  return { valid: true, formatted: formatCi(body, digit) };
}
