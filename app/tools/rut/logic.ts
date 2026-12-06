import { compact, type InvalidDocument } from "~/lib/documents";

export type RutResult = { valid: true; formatted: string } | InvalidDocument;

export function rutCheckDigit(body: string) {
  let sum = 0;
  for (let index = 0; index < body.length; index++) {
    sum += Number(body[body.length - 1 - index]) * ((index % 6) + 2);
  }
  const digit = 11 - (sum % 11);
  return digit === 11 ? "0" : digit === 10 ? "K" : String(digit);
}

export function formatRut(body: string, digit: string) {
  return `${body.replace(/\B(?=(\d{3})+$)/g, ".")}-${digit}`;
}

export function checkRut(input: string): RutResult {
  const value = compact(input);
  if (!value) return { valid: false, problem: "length" };
  if (!/^[\dK]+$/.test(value)) return { valid: false, problem: "characters" };
  const parts = input.split("-");
  const misplacedHyphen = parts.length > 2 || (parts.length === 2 && compact(parts[1]).length !== 1);
  if (misplacedHyphen || value.slice(0, -1).includes("K")) return { valid: false, problem: "format" };
  const body = value.slice(0, -1).replace(/^0+/, "");
  if (body.length < 1 || body.length > 9) return { valid: false, problem: "length" };
  const digit = value.slice(-1);
  if (rutCheckDigit(body) !== digit) return { valid: false, problem: "checkDigit" };
  return { valid: true, formatted: formatRut(body, digit) };
}
