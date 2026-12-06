import { isoDate, parseIsoDate, weekdayOf, weekdays } from "../calendar";
import {
  applyRules,
  type CountryCalendar,
  fixed,
  fromEaster,
  holiday,
  type Holiday,
  listed,
  type Name,
  type Rule,
  shared,
} from "../holidays";

const fixedRules: Rule[] = [
  { name: shared.newYear, date: fixed(1, 1) },
  { name: shared.carnival, date: fromEaster(-48) },
  { name: shared.carnival, date: fromEaster(-47) },
  {
    name: {
      es: "Día Nacional de la Memoria por la Verdad y la Justicia",
      pt: "Dia Nacional da Memória pela Verdade e pela Justiça",
      en: "National Day of Remembrance for Truth and Justice",
    },
    date: fixed(3, 24),
  },
  { name: shared.goodFriday, date: fromEaster(-2) },
  {
    name: {
      es: "Día del Veterano y de los Caídos en la Guerra de Malvinas",
      pt: "Dia do Veterano e dos Mortos na Guerra das Malvinas",
      en: "Malvinas War Veterans and Fallen Day",
    },
    date: fixed(4, 2),
  },
  { name: shared.labour, date: fixed(5, 1) },
  {
    name: { es: "Día de la Revolución de Mayo", pt: "Dia da Revolução de Maio", en: "May Revolution Day" },
    date: fixed(5, 25),
  },
  {
    name: {
      es: "Paso a la Inmortalidad del General Manuel Belgrano",
      pt: "Homenagem ao General Manuel Belgrano",
      en: "Tribute to General Manuel Belgrano",
    },
    date: fixed(6, 20),
  },
  { name: shared.independence, date: fixed(7, 9) },
  {
    name: { es: "Día de la Inmaculada Concepción de María", pt: "Imaculada Conceição", en: "Immaculate Conception" },
    date: fixed(12, 8),
  },
  { name: shared.christmas, date: fixed(12, 25) },
];

const movableRules: Rule[] = [
  {
    name: {
      es: "Paso a la Inmortalidad del General Martín Miguel de Güemes",
      pt: "Homenagem ao General Martín Miguel de Güemes",
      en: "Tribute to General Martín Miguel de Güemes",
    },
    date: fixed(6, 17),
  },
  {
    name: {
      es: "Paso a la Inmortalidad del General José de San Martín",
      pt: "Homenagem ao General José de San Martín",
      en: "Tribute to General José de San Martín",
    },
    date: fixed(8, 17),
  },
  {
    name: {
      es: "Día del Respeto a la Diversidad Cultural",
      pt: "Dia do Respeito à Diversidade Cultural",
      en: "Day of Respect for Cultural Diversity",
    },
    date: fixed(10, 12),
  },
  {
    name: { es: "Día de la Soberanía Nacional", pt: "Dia da Soberania Nacional", en: "National Sovereignty Day" },
    date: fixed(11, 20),
  },
];

const shifts: Record<number, number> = {
  [weekdays.tuesday]: -1,
  [weekdays.wednesday]: -2,
  [weekdays.thursday]: 4,
  [weekdays.friday]: 3,
};

const decreedMoves: Record<string, string> = {
  "2025-10-12": "2025-10-10",
};

const oneOff: { date: string; name: Name }[] = [
  {
    date: "2026-11-09",
    name: { es: "Visita del papa León XIV", pt: "Visita do papa Leão XIV", en: "Visit of Pope Leo XIV" },
  },
];

const tourismDays: Record<number, string[]> = {
  2025: ["2025-05-02", "2025-08-15", "2025-11-21"],
  2026: ["2026-03-23", "2026-07-10", "2026-12-07"],
};

function moved(day: number, fixedDays: Set<number>) {
  const decreed = decreedMoves[isoDate(day)];
  if (decreed) return parseIsoDate(decreed) ?? day;
  const target = day + (shifts[weekdayOf(day)] ?? 0);
  return fixedDays.has(target) ? day : target;
}

function holidays(year: number): Holiday[] {
  const fixedHolidays = applyRules(fixedRules, year);
  const fixedDays = new Set(fixedHolidays.map((entry) => entry.day));
  const movable = applyRules(movableRules, year).map((entry) => holiday(moved(entry.day, fixedDays), entry.name, entry.day));
  const extra = oneOff.flatMap(({ date, name }) => {
    const day = parseIsoDate(date);
    return day !== null && date.startsWith(`${year}-`) ? [holiday(day, name)] : [];
  });
  return [...fixedHolidays, ...movable, ...extra];
}

export const argentina: CountryCalendar = {
  holidays,
  optional: (year) => [
    ...applyRules([{ name: shared.holyThursday, date: fromEaster(-3) }], year),
    ...listed(
      tourismDays,
      {
        es: "Día no laborable con fines turísticos",
        pt: "Folga com fins turísticos",
        en: "Non-working day for tourism",
      },
      year,
    ),
  ],
  verified: [2025, 2026],
  source: "https://www.argentina.gob.ar/feriados",
};
