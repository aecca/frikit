import { compact, type InvalidDocument } from "~/lib/documents";
import { banks } from "./banks";
import { plazas } from "./plazas";

export type Plaza = { code: string; city?: string; state?: string };

export type ClabeResult =
  | { valid: true; formatted: string; bank: { code: string; name: string }; plaza: Plaza }
  | InvalidDocument;

const weights = [3, 7, 1];

export function clabeCheckDigit(firstSeventeen: string) {
  const sum = [...firstSeventeen.slice(0, 17)].reduce(
    (total, digit, index) => total + ((Number(digit) * weights[index % 3]) % 10),
    0,
  );
  return (10 - (sum % 10)) % 10;
}

export function checkClabe(input: string): ClabeResult {
  const clabe = compact(input);
  if (!/^\d+$/.test(clabe)) return { valid: false, problem: "characters" };
  if (clabe.length !== 18) return { valid: false, problem: "length" };
  const bankCode = clabe.slice(0, 3);
  const bank = banks.get(bankCode);
  if (!bank) return { valid: false, problem: "prefix" };
  if (clabeCheckDigit(clabe) !== Number(clabe[17])) return { valid: false, problem: "checkDigit" };
  const plazaCode = clabe.slice(3, 6);
  return {
    valid: true,
    formatted: clabe,
    bank: { code: bankCode, name: bank },
    plaza: { code: plazaCode, ...plazas.get(plazaCode) },
  };
}
