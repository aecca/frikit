import { compact, type InvalidDocument } from "~/lib/documents";

export type RucKind = "company" | "person" | "other";

export type RucResult = { valid: true; ruc: string; kind: RucKind; dni?: string } | InvalidDocument;

const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
const prefixes = ["10", "15", "16", "17", "20"];

export function rucCheckDigit(firstTen: string) {
  const sum = weights.reduce((total, weight, index) => total + weight * Number(firstTen[index]), 0);
  const digit = 11 - (sum % 11);
  return digit === 10 ? 0 : digit === 11 ? 1 : digit;
}

export function checkRuc(input: string): RucResult {
  const ruc = compact(input);
  if (!/^\d+$/.test(ruc)) return { valid: false, problem: "characters" };
  if (ruc.length !== 11) return { valid: false, problem: "length" };
  const prefix = ruc.slice(0, 2);
  if (!prefixes.includes(prefix)) return { valid: false, problem: "prefix" };
  if (rucCheckDigit(ruc) !== Number(ruc[10])) return { valid: false, problem: "checkDigit" };
  if (prefix === "20") return { valid: true, ruc, kind: "company" };
  if (prefix === "10") return { valid: true, ruc, kind: "person", dni: ruc.slice(2, 10) };
  return { valid: true, ruc, kind: "other" };
}
