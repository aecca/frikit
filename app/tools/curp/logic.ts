import { compact, type InvalidDocument } from "~/lib/documents";

export const curpStates = [
  "AS",
  "BC",
  "BS",
  "CC",
  "CL",
  "CM",
  "CS",
  "CH",
  "DF",
  "DG",
  "GT",
  "GR",
  "HG",
  "JC",
  "MC",
  "MN",
  "MS",
  "NT",
  "NL",
  "OC",
  "PL",
  "QT",
  "QR",
  "SP",
  "SL",
  "SR",
  "TC",
  "TS",
  "TL",
  "VZ",
  "YN",
  "ZS",
  "NE",
] as const;

export type CurpState = (typeof curpStates)[number];

export type Region = Exclude<CurpState, "NE">;

export const regions: Record<Region, string> = {
  AS: "Aguascalientes",
  BC: "Baja California",
  BS: "Baja California Sur",
  CC: "Campeche",
  CL: "Coahuila",
  CM: "Colima",
  CS: "Chiapas",
  CH: "Chihuahua",
  DF: "Ciudad de México",
  DG: "Durango",
  GT: "Guanajuato",
  GR: "Guerrero",
  HG: "Hidalgo",
  JC: "Jalisco",
  MC: "Estado de México",
  MN: "Michoacán",
  MS: "Morelos",
  NT: "Nayarit",
  NL: "Nuevo León",
  OC: "Oaxaca",
  PL: "Puebla",
  QT: "Querétaro",
  QR: "Quintana Roo",
  SP: "San Luis Potosí",
  SL: "Sinaloa",
  SR: "Sonora",
  TC: "Tabasco",
  TS: "Tamaulipas",
  TL: "Tlaxcala",
  VZ: "Veracruz",
  YN: "Yucatán",
  ZS: "Zacatecas",
};

export type CurpSex = "H" | "M" | "X";

export type CurpResult =
  | { valid: true; curp: string; sex: CurpSex; birth: string; state: CurpState }
  | InvalidDocument;

const shape = /^[A-Z][AEIOUX][A-Z]{2}\d{6}([HMX])([A-Z]{2})[B-DF-HJ-NP-TV-Z]{3}[0-9A-J]\d$/;

const values = "0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ";

export function curpCheckDigit(firstSeventeen: string) {
  const sum = [...firstSeventeen].reduce((total, char, index) => total + values.indexOf(char) * (18 - index), 0);
  return (10 - (sum % 10)) % 10;
}

function isState(code: string): code is CurpState {
  return (curpStates as readonly string[]).includes(code);
}

function isSex(code: string): code is CurpSex {
  return code === "H" || code === "M" || code === "X";
}

function isoDay(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function realDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  const exists = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return exists ? date.toISOString().slice(0, 10) : null;
}

export function checkCurp(input: string, today = new Date()): CurpResult {
  const curp = compact(input);
  if (!/^[A-Z0-9]+$/.test(curp)) return { valid: false, problem: "characters" };
  if (curp.length !== 18) return { valid: false, problem: "length" };
  const [, sex = "", state = ""] = shape.exec(curp) ?? [];
  if (!isSex(sex) || !isState(state)) return { valid: false, problem: "format" };
  const century = /\d/.test(curp[16]) ? 1900 : 2000;
  const birth = realDate(century + Number(curp.slice(4, 6)), Number(curp.slice(6, 8)), Number(curp.slice(8, 10)));
  if (!birth || birth > isoDay(today)) return { valid: false, problem: "date" };
  if (curpCheckDigit(curp.slice(0, 17)) !== Number(curp[17])) return { valid: false, problem: "checkDigit" };
  return { valid: true, curp, sex, birth, state };
}
