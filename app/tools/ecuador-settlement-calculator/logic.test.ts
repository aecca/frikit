import { describe, expect, it } from "vitest";
import { dismissalMonths, type SettlementInput, settle, vacationDaysIn } from "./logic";

const resignation: SettlementInput = {
  start: "2022-03-01",
  end: "2026-06-15",
  salary: 1000,
  variable: 0,
  reason: "resignation",
  region: "sierra",
  mode: "monthly",
  unusedDays: 0,
  unpaidFundMonths: 0,
  paid: false,
};

describe("Ecuador final settlement", () => {
  it("adds the last month, its 13th and 14th, vacation, reserve fund and the desahucio bonus on a resignation with notice", () => {
    expect(settle(resignation)).toEqual({
      service: { months: 51, days: 15 },
      pay: 1000,
      salary: { days: 15, amount: 500 },
      thirteenth: { amount: 41.67, time: null },
      fourteenth: { amount: 20.08, time: null, wage: 482 },
      pendingBonus: null,
      pendingOwed: 0,
      vacations: { days: 15, time: { months: 3, days: 15 }, amount: 145.83 },
      unused: { days: 0, amount: 0 },
      reserveFund: { days: 15, amount: 41.65 },
      unpaidReserveFund: { months: 0, amount: 0 },
      desahucio: 1072.92,
      severance: { months: 0, amount: 0 },
      noNotice: 0,
      total: 1822.15,
    });
  });

  it("pays an unfair dismissal with one-sum bonuses, the unpaid 13th of the period just ended and the seniority days (articles 69, 185 and 188)", () => {
    const result = settle({
      ...resignation,
      start: "2019-02-18",
      end: "2026-12-07",
      salary: 1200,
      variable: 150,
      reason: "dismissal",
      region: "costa",
      mode: "accumulated",
      unusedDays: 10,
      unpaidFundMonths: 2,
    });
    expect(result).toMatchObject({
      service: { months: 93, days: 20 },
      pay: 1350,
      salary: { days: 7, amount: 280 },
      thirteenth: { amount: 26.25, time: { months: 0, days: 7 } },
      fourteenth: { amount: 370.87, time: { months: 9, days: 7 }, wage: 482 },
      pendingBonus: { bonus: "thirteenth", year: 2026, amount: 1350 },
      pendingOwed: 1350,
      vacations: { days: 18, time: { months: 9, days: 20 }, amount: 652.5 },
      unused: { days: 10, amount: 450 },
      reserveFund: { days: 7, amount: 23.32 },
      unpaidReserveFund: { months: 2, amount: 224.91 },
      desahucio: 2634.38,
      severance: { months: 8, amount: 10800 },
      total: 16812.23,
    });
    expect(settle({ ...resignation, start: "2019-02-18", end: "2026-12-07", mode: "accumulated", paid: true })).toMatchObject({
      pendingBonus: { year: 2026, amount: 1000 },
      pendingOwed: 0,
    });
  });

  it("deducts 15 days of pay for leaving without notice and pays no bonus (article 190)", () => {
    expect(settle({ ...resignation, start: "2026-01-10", end: "2026-04-20", salary: 600, reason: "abandonment" })).toMatchObject({
      service: { months: 3, days: 11 },
      salary: { days: 20, amount: 400 },
      thirteenth: { amount: 33.33 },
      fourteenth: { amount: 26.78 },
      vacations: { amount: 84.17 },
      reserveFund: { days: 0, amount: 0 },
      desahucio: 0,
      noNotice: 300,
      total: 244.28,
    });
    expect(settle({ ...resignation, start: "2026-04-01", end: "2026-04-03", salary: 600, reason: "abandonment" }).total).toBe(0);
  });

  it("pays neither bonus nor severance after a visto bueno", () => {
    expect(settle({ ...resignation, reason: "cause" })).toMatchObject({ desahucio: 0, severance: { amount: 0 }, total: 749.23 });
  });

  it("counts 3 months of severance up to 3 years and a whole year for any part beyond (article 188)", () => {
    expect(dismissalMonths({ months: 25, days: 0 })).toBe(3);
    expect(dismissalMonths({ months: 36, days: 0 })).toBe(3);
    expect(dismissalMonths({ months: 36, days: 1 })).toBe(4);
    expect(dismissalMonths({ months: 366, days: 0 })).toBe(25);
  });

  it("adds a vacation day per year beyond the fifth, up to 15 (article 69)", () => {
    expect([1, 5, 6, 8, 20, 21, 40].map(vacationDaysIn)).toEqual([15, 15, 16, 18, 30, 30, 30]);
  });
});
