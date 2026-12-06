import { dayOf, juneSolstice, localDay, weekdayOf, weekdays } from "../calendar";
import { applyRules, type CountryCalendar, fixed, fromEaster, type Name, type Rule, shared } from "../holidays";

const continentalWinterOffset = -4;

function toNearestMonday(day: number) {
  const weekday = weekdayOf(day);
  if (weekday >= weekdays.tuesday && weekday <= weekdays.thursday) return day - (weekday - weekdays.monday);
  if (weekday === weekdays.friday) return day + 3;
  return day;
}

function churchesDay(day: number) {
  const weekday = weekdayOf(day);
  if (weekday === weekdays.tuesday) return day - 4;
  if (weekday === weekdays.wednesday) return day + 2;
  return day;
}

function indigenousPeoplesDay(year: number) {
  return year === 2021 ? dayOf(2021, 6, 21) : localDay(juneSolstice(year), continentalWinterOffset);
}

const extraIndependence: Name = {
  es: "Feriado adicional de Fiestas Patrias",
  pt: "Feriado adicional das Festas Pátrias",
  en: "Extra Independence holiday",
};

function independenceBridge(year: number) {
  const independence = dayOf(year, 9, 18);
  const weekday = weekdayOf(independence);
  if (year >= 2017 && weekday === weekdays.saturday) return independence - 1;
  if (weekday === weekdays.tuesday) return independence - 1;
  if (weekday === weekdays.wednesday) return independence + 2;
  return null;
}

const rules: Rule[] = [
  { name: shared.newYear, date: fixed(1, 1) },
  {
    name: { es: "Feriado adicional de Año Nuevo", pt: "Feriado adicional de Ano-Novo", en: "Extra New Year holiday" },
    date: (year) => (weekdayOf(dayOf(year, 1, 1)) === weekdays.sunday ? dayOf(year, 1, 2) : null),
    since: 2017,
  },
  { name: shared.goodFriday, date: fromEaster(-2) },
  { name: { es: "Sábado Santo", pt: "Sábado de Aleluia", en: "Holy Saturday" }, date: fromEaster(-1) },
  { name: { es: "Día Nacional del Trabajo", pt: "Dia Nacional do Trabalho", en: "Labor Day" }, date: fixed(5, 1) },
  { name: { es: "Día de las Glorias Navales", pt: "Dia das Glórias Navais", en: "Navy Day" }, date: fixed(5, 21) },
  {
    name: {
      es: "Día Nacional de los Pueblos Indígenas",
      pt: "Dia Nacional dos Povos Indígenas",
      en: "National Indigenous Peoples Day",
    },
    date: indigenousPeoplesDay,
    since: 2021,
  },
  { name: shared.peterAndPaul, date: fixed(6, 29), move: toNearestMonday },
  {
    name: { es: "Virgen del Carmen", pt: "Virgem do Carmo", en: "Our Lady of Mount Carmel" },
    date: fixed(7, 16),
    since: 2007,
  },
  { name: shared.assumption, date: fixed(8, 15) },
  { name: extraIndependence, date: independenceBridge, since: 2007 },
  { name: { es: "Independencia Nacional", pt: "Independência do Chile", en: "Independence Day" }, date: fixed(9, 18) },
  { name: { es: "Día de las Glorias del Ejército", pt: "Dia das Glórias do Exército", en: "Army Day" }, date: fixed(9, 19) },
  {
    name: { es: "Encuentro de Dos Mundos", pt: "Encontro de Dois Mundos", en: "Meeting of Two Worlds Day" },
    date: fixed(10, 12),
    move: toNearestMonday,
  },
  {
    name: {
      es: "Día de las Iglesias Evangélicas y Protestantes",
      pt: "Dia das Igrejas Evangélicas e Protestantes",
      en: "Evangelical and Protestant Churches Day",
    },
    date: fixed(10, 31),
    move: churchesDay,
    since: 2008,
  },
  { name: { es: "Día de Todos los Santos", pt: "Dia de Todos os Santos", en: "All Saints' Day" }, date: fixed(11, 1) },
  { name: shared.immaculateConception, date: fixed(12, 8) },
  { name: shared.christmas, date: fixed(12, 25) },
];

export const chile: CountryCalendar = {
  holidays: (year) => applyRules(rules, year),
  verified: [2025, 2027],
  source: "https://www.gob.cl/noticias/feriados-2026-revisa-cuantos-habra-y-cuales-son-irrenunciables/",
};
