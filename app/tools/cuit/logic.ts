import { compact, type InvalidDocument } from "~/lib/documents";

export type CuitKind = "person" | "entity";

export type CuitResult = { valid: true; formatted: string; kind: CuitKind } | InvalidDocument;

const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

const kinds = new Map<string, CuitKind>([
  ["20", "person"],
  ["23", "person"],
  ["24", "person"],
  ["25", "person"],
  ["26", "person"],
  ["27", "person"],
  ["30", "entity"],
  ["33", "entity"],
  ["34", "entity"],
]);

export function cuitCheckDigit(firstTen: string) {
  const rest = weights.reduce((total, weight, index) => total + weight * Number(firstTen[index]), 0) % 11;
  if (rest === 0) return 0;
  return rest === 1 ? null : 11 - rest;
}

export function checkCuit(input: string): CuitResult {
  const cuit = compact(input);
  if (!/^\d+$/.test(cuit)) return { valid: false, problem: "characters" };
  if (cuit.length !== 11) return { valid: false, problem: "length" };
  const kind = kinds.get(cuit.slice(0, 2));
  if (!kind) return { valid: false, problem: "prefix" };
  if (cuitCheckDigit(cuit) !== Number(cuit[10])) return { valid: false, problem: "checkDigit" };
  return { valid: true, formatted: `${cuit.slice(0, 2)}-${cuit.slice(2, 10)}-${cuit[10]}`, kind };
}
