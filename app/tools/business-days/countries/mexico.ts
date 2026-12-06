import { dayOf, nthWeekday, weekdays } from "../calendar";
import { applyRules, type CountryCalendar, fixed, type Rule, shared } from "../holidays";

const rules: Rule[] = [
  { name: shared.newYear, date: fixed(1, 1) },
  {
    name: { es: "Día de la Constitución", pt: "Dia da Constituição", en: "Constitution Day" },
    date: (year) => nthWeekday(year, 2, weekdays.monday, 1),
  },
  {
    name: { es: "Natalicio de Benito Juárez", pt: "Nascimento de Benito Juárez", en: "Benito Juárez's Birthday" },
    date: (year) => nthWeekday(year, 3, weekdays.monday, 3),
  },
  { name: shared.labour, date: fixed(5, 1) },
  { name: shared.independence, date: fixed(9, 16) },
  {
    name: {
      es: "Transmisión del Poder Ejecutivo Federal",
      pt: "Posse do presidente da República",
      en: "Presidential inauguration",
    },
    date: (year) => ((year - 2024) % 6 === 0 ? dayOf(year, 10, 1) : null),
    since: 2024,
  },
  {
    name: { es: "Día de la Revolución", pt: "Dia da Revolução", en: "Revolution Day" },
    date: (year) => nthWeekday(year, 11, weekdays.monday, 3),
  },
  { name: shared.christmas, date: fixed(12, 25) },
];

export const mexico: CountryCalendar = {
  holidays: (year) => applyRules(rules, year),
  verified: [2025, 2027],
  source: "https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf",
};
