import { compact, type InvalidDocument } from "~/lib/documents";
import { entities } from "./entities";

export type CbuResult =
  | { valid: true; formatted: string; kind: "cbu"; bank: { code: string; name: string }; branch: string }
  | { valid: true; formatted: string; kind: "cvu"; provider: string }
  | InvalidDocument;

const firstWeights = [7, 1, 3, 9, 7, 1, 3];
const secondWeights = [3, 9, 7, 1, 3, 9, 7, 1, 3, 9, 7, 1, 3];

function checkDigit(digits: string, weights: number[]) {
  const sum = weights.reduce((total, weight, index) => total + weight * Number(digits[index]), 0);
  return (10 - (sum % 10)) % 10;
}

export function cbuCheckDigits(cbu: string) {
  return `${checkDigit(cbu.slice(0, 7), firstWeights)}${checkDigit(cbu.slice(8, 21), secondWeights)}`;
}

export function checkCbu(input: string): CbuResult {
  const cbu = compact(input);
  if (!/^\d+$/.test(cbu)) return { valid: false, problem: "characters" };
  if (cbu.length !== 22) return { valid: false, problem: "length" };
  if (/^(\d)\1*$/.test(cbu)) return { valid: false, problem: "repeated" };
  const code = cbu.slice(0, 3);
  const bank = entities.get(code);
  if (code !== "000" && !bank) return { valid: false, problem: "prefix" };
  if (cbuCheckDigits(cbu) !== `${cbu[7]}${cbu[21]}`) return { valid: false, problem: "checkDigit" };
  if (!bank) return { valid: true, formatted: cbu, kind: "cvu", provider: cbu.slice(3, 7) };
  return { valid: true, formatted: cbu, kind: "cbu", bank: { code, name: bank }, branch: cbu.slice(3, 7) };
}
