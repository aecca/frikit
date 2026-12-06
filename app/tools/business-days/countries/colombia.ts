import { nextMonday } from "../calendar";
import { applyRules, type CountryCalendar, fixed, fromEaster, type Rule, shared } from "../holidays";

const rules: Rule[] = [
  { name: shared.newYear, date: fixed(1, 1) },
  { name: { es: "Día de los Reyes Magos", pt: "Dia de Reis", en: "Epiphany" }, date: fixed(1, 6), move: nextMonday },
  { name: { es: "Día de San José", pt: "Dia de São José", en: "Saint Joseph's Day" }, date: fixed(3, 19), move: nextMonday },
  { name: shared.holyThursday, date: fromEaster(-3) },
  { name: shared.goodFriday, date: fromEaster(-2) },
  { name: shared.labour, date: fixed(5, 1) },
  {
    name: { es: "Ascensión del Señor", pt: "Ascensão do Senhor", en: "Ascension Day" },
    date: fromEaster(39),
    move: nextMonday,
  },
  { name: shared.corpusChristi, date: fromEaster(60), move: nextMonday },
  {
    name: { es: "Sagrado Corazón de Jesús", pt: "Sagrado Coração de Jesus", en: "Sacred Heart" },
    date: fromEaster(68),
    move: nextMonday,
  },
  { name: shared.peterAndPaul, date: fixed(6, 29), move: nextMonday },
  {
    name: {
      es: "Nuestra Señora del Rosario de Chiquinquirá",
      pt: "Nossa Senhora do Rosário de Chiquinquirá",
      en: "Our Lady of the Rosary of Chiquinquirá",
    },
    date: fixed(7, 9),
    move: nextMonday,
    since: 2026,
  },
  { name: shared.independence, date: fixed(7, 20) },
  { name: { es: "Batalla de Boyacá", pt: "Batalha de Boyacá", en: "Battle of Boyacá" }, date: fixed(8, 7) },
  { name: shared.assumption, date: fixed(8, 15), move: nextMonday },
  { name: { es: "Día de la Raza", pt: "Dia da Raça", en: "Columbus Day" }, date: fixed(10, 12), move: nextMonday },
  { name: shared.allSaints, date: fixed(11, 1), move: nextMonday },
  {
    name: { es: "Independencia de Cartagena", pt: "Independência de Cartagena", en: "Independence of Cartagena" },
    date: fixed(11, 11),
    move: nextMonday,
  },
  { name: shared.immaculateConception, date: fixed(12, 8) },
  { name: shared.christmas, date: fixed(12, 25) },
];

export const colombia: CountryCalendar = {
  holidays: (year) => applyRules(rules, year),
  verified: [2025, 2027],
  source: "https://sedeelectronica.minhacienda.gov.co/SedeElectronica/info/inicio.do?formAction=btDiasInhabiles",
};
