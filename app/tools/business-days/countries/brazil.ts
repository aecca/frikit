import { applyRules, type CountryCalendar, fixed, fromEaster, type Rule, shared } from "../holidays";

const rules: Rule[] = [
  { name: { es: "Año Nuevo", pt: "Confraternização Universal", en: "New Year's Day" }, date: fixed(1, 1) },
  { name: { es: "Viernes Santo", pt: "Paixão de Cristo", en: "Good Friday" }, date: fromEaster(-2) },
  { name: { es: "Tiradentes", pt: "Tiradentes", en: "Tiradentes Day" }, date: fixed(4, 21) },
  { name: shared.labour, date: fixed(5, 1) },
  {
    name: { es: "Independencia de Brasil", pt: "Independência do Brasil", en: "Independence Day" },
    date: fixed(9, 7),
  },
  {
    name: { es: "Nuestra Señora Aparecida", pt: "Nossa Senhora Aparecida", en: "Our Lady of Aparecida" },
    date: fixed(10, 12),
  },
  { name: { es: "Día de los Difuntos", pt: "Finados", en: "All Souls' Day" }, date: fixed(11, 2) },
  {
    name: { es: "Proclamación de la República", pt: "Proclamação da República", en: "Republic Day" },
    date: fixed(11, 15),
  },
  {
    name: {
      es: "Día de Zumbi y de la Conciencia Negra",
      pt: "Dia Nacional de Zumbi e da Consciência Negra",
      en: "Black Awareness Day",
    },
    date: fixed(11, 20),
    since: 2024,
  },
  { name: shared.christmas, date: fixed(12, 25) },
];

const facultative: Rule[] = [
  { name: shared.carnival, date: fromEaster(-48) },
  { name: shared.carnival, date: fromEaster(-47) },
  { name: shared.corpusChristi, date: fromEaster(60) },
];

export const brazil: CountryCalendar = {
  holidays: (year) => applyRules(rules, year),
  optional: (year) => applyRules(facultative, year),
  verified: [2025, 2027],
  source: "https://www.gov.br/gestao/pt-br/assuntos/noticias/2025/dezembro/confira-o-calendario-oficial-de-feriados-nacionais-e-pontos-facultativos-em-2026",
};
