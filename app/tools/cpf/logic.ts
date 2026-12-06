import { compact, type InvalidDocument } from "~/lib/documents";

export type CpfResult = { valid: true; formatted: string; states: string[] } | InvalidDocument;

const regions = [
  ["RS"],
  ["DF", "GO", "MT", "MS", "TO"],
  ["PA", "AM", "AC", "AP", "RO", "RR"],
  ["CE", "MA", "PI"],
  ["PE", "RN", "PB", "AL"],
  ["BA", "SE"],
  ["MG"],
  ["RJ", "ES"],
  ["SP"],
  ["PR", "SC"],
];

function checkDigit(digits: string) {
  const sum = [...digits].reduce((total, digit, index) => total + Number(digit) * (digits.length + 1 - index), 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

export function cpfCheckDigits(firstNine: string) {
  const first = checkDigit(firstNine);
  return `${first}${checkDigit(`${firstNine}${first}`)}`;
}

export function checkCpf(input: string): CpfResult {
  const cpf = compact(input);
  if (!/^\d+$/.test(cpf)) return { valid: false, problem: "characters" };
  if (cpf.length !== 11) return { valid: false, problem: "length" };
  if (/^(\d)\1*$/.test(cpf)) return { valid: false, problem: "repeated" };
  if (cpfCheckDigits(cpf.slice(0, 9)) !== cpf.slice(9)) return { valid: false, problem: "checkDigit" };
  return {
    valid: true,
    formatted: `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`,
    states: regions[Number(cpf[8])],
  };
}
