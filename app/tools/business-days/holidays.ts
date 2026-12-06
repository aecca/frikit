import type { Localized } from "~/lib/paths";
import { dayOf, easterSunday, parseIsoDate } from "./calendar";

export type Name = Localized<string>;

export type Holiday = { day: number; name: Name; movedFrom?: number };

export type CountryCalendar = {
  holidays: (year: number) => Holiday[];
  optional?: (year: number) => Holiday[];
  verified: readonly [number, number];
  source: string;
};

export type Rule = {
  name: Name;
  date: (year: number) => number | null;
  move?: (day: number) => number;
  since?: number;
};

export function fixed(month: number, day: number) {
  return (year: number) => dayOf(year, month, day);
}

export function fromEaster(offset: number) {
  return (year: number) => easterSunday(year) + offset;
}

export function holiday(day: number, name: Name, original = day): Holiday {
  return original === day ? { day, name } : { day, name, movedFrom: original };
}

export function applyRules(rules: Rule[], year: number) {
  return rules.flatMap((rule) => {
    if (rule.since !== undefined && year < rule.since) return [];
    const original = rule.date(year);
    if (original === null) return [];
    return [holiday(rule.move ? rule.move(original) : original, rule.name, original)];
  });
}

export function listed(dates: Record<number, string[]>, name: Name, year: number) {
  return (dates[year] ?? []).flatMap((date) => {
    const day = parseIsoDate(date);
    return day === null ? [] : [holiday(day, name)];
  });
}

export const shared = {
  newYear: { es: "Año Nuevo", pt: "Ano-Novo", en: "New Year's Day" },
  holyThursday: { es: "Jueves Santo", pt: "Quinta-feira Santa", en: "Holy Thursday" },
  goodFriday: { es: "Viernes Santo", pt: "Sexta-feira Santa", en: "Good Friday" },
  labour: { es: "Día del Trabajo", pt: "Dia do Trabalho", en: "Labor Day" },
  independence: { es: "Día de la Independencia", pt: "Dia da Independência", en: "Independence Day" },
  peterAndPaul: { es: "San Pedro y San Pablo", pt: "São Pedro e São Paulo", en: "Saints Peter and Paul" },
  assumption: { es: "Asunción de la Virgen", pt: "Assunção de Nossa Senhora", en: "Assumption Day" },
  allSaints: { es: "Todos los Santos", pt: "Todos os Santos", en: "All Saints' Day" },
  immaculateConception: { es: "Inmaculada Concepción", pt: "Imaculada Conceição", en: "Immaculate Conception" },
  christmas: { es: "Navidad", pt: "Natal", en: "Christmas Day" },
  carnival: { es: "Carnaval", pt: "Carnaval", en: "Carnival" },
  corpusChristi: { es: "Corpus Christi", pt: "Corpus Christi", en: "Corpus Christi" },
} satisfies Record<string, Name>;
