import { dayOf, weekdayOf, weekdays } from "../calendar";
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

const shifts: Record<number, number> = {
  [weekdays.tuesday]: -1,
  [weekdays.wednesday]: 2,
  [weekdays.thursday]: 1,
  [weekdays.saturday]: -1,
  [weekdays.sunday]: 1,
};

function toLongWeekend(day: number) {
  return day + (shifts[weekdayOf(day)] ?? 0);
}

const rules: Rule[] = [
  { name: shared.newYear, date: fixed(1, 1) },
  { name: shared.carnival, date: fromEaster(-48) },
  { name: shared.carnival, date: fromEaster(-47) },
  { name: shared.goodFriday, date: fromEaster(-2) },
  { name: shared.labour, date: fixed(5, 1), move: toLongWeekend },
  {
    name: { es: "Batalla del Pichincha", pt: "Batalha de Pichincha", en: "Battle of Pichincha" },
    date: fixed(5, 24),
    move: toLongWeekend,
  },
  {
    name: {
      es: "Primer Grito de la Independencia",
      pt: "Primeiro Grito de Independência",
      en: "First Cry of Independence",
    },
    date: fixed(8, 10),
    move: toLongWeekend,
  },
  {
    name: { es: "Independencia de Guayaquil", pt: "Independência de Guayaquil", en: "Independence of Guayaquil" },
    date: fixed(10, 9),
    move: toLongWeekend,
  },
  { name: shared.christmas, date: fixed(12, 25) },
];

const allSouls: Name = { es: "Día de los Difuntos", pt: "Dia de Finados", en: "All Souls' Day" };
const cuenca: Name = { es: "Independencia de Cuenca", pt: "Independência de Cuenca", en: "Independence of Cuenca" };

const novemberShifts: Record<number, [number, number]> = {
  [weekdays.sunday]: [2, 0],
  [weekdays.monday]: [0, 0],
  [weekdays.tuesday]: [0, -2],
  [weekdays.wednesday]: [2, 0],
  [weekdays.thursday]: [0, 0],
  [weekdays.friday]: [0, -2],
  [weekdays.saturday]: [-1, 1],
};

function november(year: number): Holiday[] {
  const second = dayOf(year, 11, 2);
  const third = second + 1;
  const [secondShift, thirdShift] = novemberShifts[weekdayOf(second)];
  return [holiday(second + secondShift, allSouls, second), holiday(third + thirdShift, cuenca, third)];
}

const decreedDaysOff: Record<number, string[]> = {
  2025: ["2025-01-02", "2025-01-03", "2025-04-17", "2025-10-09"],
  2026: ["2026-01-02", "2026-04-30", "2026-06-26", "2026-11-20"],
};

export const ecuador: CountryCalendar = {
  holidays: (year) => [
    ...applyRules(rules, year),
    ...november(year),
    ...listed(decreedDaysOff, { es: "Día libre por decreto", pt: "Folga por decreto", en: "Day off by decree" }, year),
  ],
  verified: [2025, 2027],
  source: "https://www.produccion.gob.ec/wp-content/uploads/2026/11/Calendario-feriados-nacionales-2025-2030-1.pdf",
};
