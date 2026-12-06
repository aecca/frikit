import { compact, type InvalidDocument } from "~/lib/documents";

export type EcuadorKind = "cedula" | "person" | "company" | "public" | "finalConsumer";

export type EcuadorResult = { valid: true; formatted: string; kind: EcuadorKind; province?: string } | InvalidDocument;

const provinces = [
  "Azuay",
  "Bolívar",
  "Cañar",
  "Carchi",
  "Cotopaxi",
  "Chimborazo",
  "El Oro",
  "Esmeraldas",
  "Guayas",
  "Imbabura",
  "Loja",
  "Los Ríos",
  "Manabí",
  "Morona Santiago",
  "Napo",
  "Pastaza",
  "Pichincha",
  "Tungurahua",
  "Zamora Chinchipe",
  "Galápagos",
  "Sucumbíos",
  "Orellana",
  "Santo Domingo de los Tsáchilas",
  "Santa Elena",
];

const abroad = "30";
const finalConsumer = "9999999999999";

export function cedulaCheckDigit(firstNine: string) {
  const sum = [...firstNine.slice(0, 9)].reduce((total, digit, index) => {
    const product = Number(digit) * (index % 2 === 0 ? 2 : 1);
    return total + (product > 9 ? product - 9 : product);
  }, 0);
  return (10 - (sum % 10)) % 10;
}

export function checkEcuadorId(input: string): EcuadorResult {
  const id = compact(input);
  if (!/^\d+$/.test(id)) return { valid: false, problem: "characters" };
  if (id.length !== 10 && id.length !== 13) return { valid: false, problem: "length" };
  if (id === finalConsumer) return { valid: true, formatted: id, kind: "finalConsumer" };
  const province = provinces[Number(id.slice(0, 2)) - 1];
  if (!province && id.slice(0, 2) !== abroad) return { valid: false, problem: "prefix" };
  const valid = (kind: EcuadorKind): EcuadorResult => ({ valid: true, formatted: id, kind, ...(province ? { province } : {}) });
  const third = Number(id[2]);
  if (id.length === 13 && third === 9) return id.endsWith("001") ? valid("company") : { valid: false, problem: "format" };
  if (id.length === 13 && third === 6 && id.endsWith("0001")) return valid("public");
  if (third > 6) return { valid: false, problem: "prefix" };
  if (id.length === 13 && !id.endsWith("001")) return { valid: false, problem: "format" };
  if (cedulaCheckDigit(id) !== Number(id[9])) return { valid: false, problem: "checkDigit" };
  return valid(id.length === 10 ? "cedula" : "person");
}
