import { compact, type InvalidDocument } from "~/lib/documents";

export type CnpjResult = { valid: true; formatted: string; order: string; headOffice: boolean } | InvalidDocument;

const firstWeights = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const secondWeights = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

function checkDigit(characters: string, weights: number[]) {
  const sum = weights.reduce((total, weight, index) => total + weight * (characters.charCodeAt(index) - 48), 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

export function cnpjCheckDigits(firstTwelve: string) {
  const first = checkDigit(firstTwelve, firstWeights);
  return `${first}${checkDigit(`${firstTwelve}${first}`, secondWeights)}`;
}

export function checkCnpj(input: string): CnpjResult {
  const cnpj = compact(input);
  if (!/^[0-9A-Z]+$/.test(cnpj)) return { valid: false, problem: "characters" };
  if (cnpj.length !== 14) return { valid: false, problem: "length" };
  if (!/^\d{2}$/.test(cnpj.slice(12))) return { valid: false, problem: "format" };
  const base = cnpj.slice(0, 12);
  if (/^(\d)\1*$/.test(base)) return { valid: false, problem: "repeated" };
  if (cnpjCheckDigits(base) !== cnpj.slice(12)) return { valid: false, problem: "checkDigit" };
  const order = cnpj.slice(8, 12);
  return {
    valid: true,
    formatted: `${cnpj.slice(0, 2)}.${cnpj.slice(2, 5)}.${cnpj.slice(5, 8)}/${order}-${cnpj.slice(12)}`,
    order,
    headOffice: order === "0001",
  };
}
