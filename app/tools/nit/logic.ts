import { compact, type InvalidDocument } from "~/lib/documents";

export type NitResult = { valid: true; formatted: string; calculated: boolean } | InvalidDocument;

const weights = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59];

export function nitCheckDigit(nit: string) {
  let sum = 0;
  for (let index = 0; index < nit.length; index++) {
    sum += Number(nit[nit.length - 1 - index]) * weights[index];
  }
  const rest = sum % 11;
  return rest > 1 ? 11 - rest : rest;
}

export function formatNit(nit: string, digit: number) {
  return `${nit.replace(/\B(?=(\d{3})+$)/g, ".")}-${digit}`;
}

export function checkNit(input: string): NitResult {
  const parts = input.split("-");
  if (parts.length > 2) return { valid: false, problem: "format" };
  const body = compact(parts[0]);
  const given = parts.length === 2 ? compact(parts[1]) : undefined;
  if (!/^\d*$/.test(body) || !/^\d*$/.test(given ?? "")) return { valid: false, problem: "characters" };
  if (given !== undefined && given.length !== 1) return { valid: false, problem: "format" };
  const nit = body.replace(/^0+/, "");
  if (nit.length < 1 || nit.length > weights.length) return { valid: false, problem: "length" };
  const digit = nitCheckDigit(nit);
  if (given !== undefined && Number(given) !== digit) return { valid: false, problem: "checkDigit" };
  return { valid: true, formatted: formatNit(nit, digit), calculated: given === undefined };
}
