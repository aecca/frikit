import { describe, expect, test } from "vitest";
import { dayOf, isoDate } from "../business-days/calendar";
import { dueDates, isOfficial, nextDue, periodYears, sourceOf, type Taxpayer } from "./logic";

const columns: Taxpayer[] = [
  { digit: 0, good: false },
  { digit: 1, good: false },
  { digit: 2, good: false },
  { digit: 4, good: false },
  { digit: 6, good: false },
  { digit: 8, good: false },
  { good: true },
];

const declarations2026 = [
  "2026-02-16 2026-02-17 2026-02-18 2026-02-19 2026-02-20 2026-02-23 2026-02-24",
  "2026-03-16 2026-03-17 2026-03-18 2026-03-19 2026-03-20 2026-03-23 2026-03-24",
  "2026-04-17 2026-04-20 2026-04-21 2026-04-22 2026-04-23 2026-04-24 2026-04-27",
  "2026-05-18 2026-05-19 2026-05-20 2026-05-21 2026-05-22 2026-05-25 2026-05-26",
  "2026-06-15 2026-06-16 2026-06-17 2026-06-18 2026-06-19 2026-06-22 2026-06-23",
  "2026-07-15 2026-07-16 2026-07-17 2026-07-20 2026-07-21 2026-07-22 2026-07-24",
  "2026-08-18 2026-08-19 2026-08-20 2026-08-21 2026-08-24 2026-08-25 2026-08-26",
  "2026-09-15 2026-09-16 2026-09-17 2026-09-18 2026-09-21 2026-09-22 2026-09-23",
  "2026-10-16 2026-10-19 2026-10-20 2026-10-21 2026-10-22 2026-10-23 2026-10-26",
  "2026-11-16 2026-11-17 2026-11-18 2026-11-19 2026-11-20 2026-11-23 2026-11-24",
  "2026-12-17 2026-12-18 2026-12-21 2026-12-22 2026-12-23 2026-12-24 2026-12-28",
  "2027-01-18 2027-01-19 2027-01-20 2027-01-21 2027-01-22 2027-01-25 2027-01-26",
];

const registers2026 = [
  "2026-02-13 2026-02-16 2026-02-17 2026-02-18 2026-02-19 2026-02-20 2026-02-23",
  "2026-03-13 2026-03-16 2026-03-17 2026-03-18 2026-03-19 2026-03-20 2026-03-23",
  "2026-04-16 2026-04-17 2026-04-20 2026-04-21 2026-04-22 2026-04-23 2026-04-24",
  "2026-05-15 2026-05-18 2026-05-19 2026-05-20 2026-05-21 2026-05-22 2026-05-25",
  "2026-06-12 2026-06-15 2026-06-16 2026-06-17 2026-06-18 2026-06-19 2026-06-22",
  "2026-07-14 2026-07-15 2026-07-16 2026-07-17 2026-07-20 2026-07-21 2026-07-22",
  "2026-08-17 2026-08-18 2026-08-19 2026-08-20 2026-08-21 2026-08-24 2026-08-25",
  "2026-09-14 2026-09-15 2026-09-16 2026-09-17 2026-09-18 2026-09-21 2026-09-22",
  "2026-10-15 2026-10-16 2026-10-19 2026-10-20 2026-10-21 2026-10-22 2026-10-23",
  "2026-11-13 2026-11-16 2026-11-17 2026-11-18 2026-11-19 2026-11-20 2026-11-23",
  "2026-12-16 2026-12-17 2026-12-18 2026-12-21 2026-12-22 2026-12-23 2026-12-24",
  "2027-01-15 2027-01-18 2027-01-19 2027-01-20 2027-01-21 2027-01-22 2027-01-25",
];

function table(kind: "declaration" | "registers") {
  const byColumn = columns.map((taxpayer) => dueDates(2026, taxpayer).map((due) => isoDate(due[kind])));
  return byColumn[0].map((_, month) => byColumn.map((dates) => dates[month]).join(" "));
}

describe("SUNAT due dates", () => {
  test("match the 2026 monthly schedule SUNAT published", () => {
    expect(table("declaration")).toEqual(declarations2026);
  });

  test("match the 2026 schedule for the sales and purchase registers", () => {
    expect(table("registers")).toEqual(registers2026);
  });

  test("give paired digits the same dates", () => {
    for (const [digit, pair] of [[3, 2], [5, 4], [7, 6], [9, 8]]) {
      expect(dueDates(2027, { digit, good: false })).toEqual(dueDates(2027, { digit: pair, good: false }));
    }
  });

  test("find the next return, also across the new year", () => {
    const zero: Taxpayer = { digit: 0, good: false };
    expect(nextDue(dayOf(2026, 12, 7), zero)).toEqual({ year: 2026, month: 11, declaration: dayOf(2026, 12, 17), registers: dayOf(2026, 12, 16) });
    expect(nextDue(dayOf(2026, 12, 17), zero)?.month).toBe(11);
    expect(nextDue(dayOf(2026, 12, 18), zero)).toMatchObject({ year: 2026, month: 12, declaration: dayOf(2027, 1, 18) });
    expect(nextDue(dayOf(2028, 2, 1), zero)).toBeNull();
  });

  test("offer the years with checked holidays and say which ones SUNAT published", () => {
    expect(periodYears()).toEqual([2026, 2027]);
    expect(isOfficial(2026)).toBe(true);
    expect(isOfficial(2027)).toBe(false);
    expect(sourceOf(2026)).toBe("https://www.sunat.gob.pe/orientacion/cronogramas/2026/cObligacionMensual2026.html");
    expect(sourceOf(2027)).toBe("https://www.sunat.gob.pe/legislacion/superin/2022/281-2022.pdf");
  });
});
