import { applyRules, type CountryCalendar, fixed, fromEaster, listed, type Rule, shared } from "../holidays";

const rules: Rule[] = [
  { name: shared.newYear, date: fixed(1, 1) },
  { name: shared.holyThursday, date: fromEaster(-3) },
  { name: shared.goodFriday, date: fromEaster(-2) },
  { name: shared.labour, date: fixed(5, 1) },
  {
    name: { es: "Batalla de Arica y Día de la Bandera", pt: "Batalha de Arica e Dia da Bandeira", en: "Battle of Arica and Flag Day" },
    date: fixed(6, 7),
    since: 2024,
  },
  { name: shared.peterAndPaul, date: fixed(6, 29) },
  {
    name: { es: "Día de la Fuerza Aérea del Perú", pt: "Dia da Força Aérea do Peru", en: "Peruvian Air Force Day" },
    date: fixed(7, 23),
    since: 2023,
  },
  { name: { es: "Fiestas Patrias", pt: "Festas Pátrias", en: "Independence Day" }, date: fixed(7, 28) },
  { name: { es: "Fiestas Patrias", pt: "Festas Pátrias", en: "Independence Day holiday" }, date: fixed(7, 29) },
  { name: { es: "Batalla de Junín", pt: "Batalha de Junín", en: "Battle of Junín" }, date: fixed(8, 6), since: 2022 },
  { name: { es: "Santa Rosa de Lima", pt: "Santa Rosa de Lima", en: "Saint Rose of Lima" }, date: fixed(8, 30) },
  { name: { es: "Combate de Angamos", pt: "Combate de Angamos", en: "Battle of Angamos" }, date: fixed(10, 8) },
  { name: shared.allSaints, date: fixed(11, 1) },
  { name: shared.immaculateConception, date: fixed(12, 8) },
  { name: { es: "Batalla de Ayacucho", pt: "Batalha de Ayacucho", en: "Battle of Ayacucho" }, date: fixed(12, 9), since: 2022 },
  { name: shared.christmas, date: fixed(12, 25) },
];

const publicSectorDaysOff: Record<number, string[]> = {
  2025: ["2025-05-02", "2025-12-26"],
  2026: ["2026-01-02", "2026-07-27"],
};

export const peru: CountryCalendar = {
  holidays: (year) => applyRules(rules, year),
  optional: (year) =>
    listed(
      publicSectorDaysOff,
      { es: "Día no laborable del sector público", pt: "Folga do setor público", en: "Public-sector day off" },
      year,
    ),
  verified: [2025, 2027],
  source: "https://www.gob.pe/feriados",
};
