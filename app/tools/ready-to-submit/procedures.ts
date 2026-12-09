import type { Country } from "~/lib/country";
import { type Entry, inForce, type ProcedureRules, readData, sourcesOf, today } from "~/lib/country-data";
import argentina from "../../../data/ar/procedures.json";
import brazil from "../../../data/br/procedures.json";
import chile from "../../../data/cl/procedures.json";
import colombia from "../../../data/co/procedures.json";
import mexico from "../../../data/mx/procedures.json";
import peru from "../../../data/pe/procedures.json";
import unitedStates from "../../../data/us/procedures.json";

export type Amount = { value: number; unit: "KB" | "MB" };

export type Photo = {
  ratio: readonly [number, number];
  width?: number;
  height?: number;
  shortest?: number;
  longest?: number;
  min?: Amount;
  max: Amount;
  dpi?: number;
  compression?: number;
};

export type Region = Country | "US";

export type Rules = {
  country?: Region;
  formats: readonly string[];
  perFile?: Amount;
  total?: Amount;
  files?: number;
  single?: boolean;
  separate?: boolean;
  zip?: Amount;
  photo?: Photo;
  plainNames?: boolean;
};

export type Procedure = Rules & { country: Region; sources: readonly string[] };

export const procedureIds = [
  "pe-sunat-mesa-partes",
  "pe-sunat-devolucion",
  "pe-sunedu-foto",
  "pe-pj-mesa-partes",
  "mx-sat-devolucion",
  "mx-condusef-queja",
  "co-visa-foto",
  "co-visa-documentos",
  "br-receita-ecac",
  "ar-arca-presentaciones",
  "cl-migraciones-residencia",
  "us-visa-foto",
] as const;

export type ProcedureId = (typeof procedureIds)[number];

const rulesById: Record<string, Entry<ProcedureRules>[]> = {
  ...readData("ar/procedures.json", argentina),
  ...readData("br/procedures.json", brazil),
  ...readData("cl/procedures.json", chile),
  ...readData("co/procedures.json", colombia),
  ...readData("mx/procedures.json", mexico),
  ...readData("pe/procedures.json", peru),
  ...readData("us/procedures.json", unitedStates),
};

const ownChoices: Partial<Record<ProcedureId, Partial<Photo>>> = { "co-visa-foto": { longest: 1200 } };

function procedureOf(id: ProcedureId): Procedure {
  const entries = Object.hasOwn(rulesById, id) ? rulesById[id] : null;
  if (!entries) throw new Error(`data/${id.slice(0, 2)}/procedures.json: missing ${id}`);
  const entry = inForce(entries, today());
  const rules = entry.value;
  const photo = rules.photo && { ...rules.photo, ...ownChoices[id] };
  return { country: id.slice(0, 2).toUpperCase() as Region, sources: sourcesOf(entry), ...rules, ...(photo && { photo }) };
}

export const procedures = Object.fromEntries(procedureIds.map((id) => [id, procedureOf(id)])) as Record<ProcedureId, Procedure>;

export function maxBytes(amount: Amount) {
  return amount.value * (amount.unit === "MB" ? 1_000_000 : 1_000);
}

export function minBytes(amount: Amount) {
  return amount.value * (amount.unit === "MB" ? 1_048_576 : 1_024);
}
