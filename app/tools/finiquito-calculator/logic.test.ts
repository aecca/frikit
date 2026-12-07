import { describe, expect, it } from "vitest";
import { type FiniquitoInput, minimumWageOn, serviceOf, settle, vacationDays } from "./logic";

const base: FiniquitoInput = {
  start: "2024-03-15",
  end: "2026-12-07",
  monthly: 15000,
  exit: "resignation",
  bonusDays: 15,
  vacationRate: 0.25,
  pendingDays: 0,
  unpaidDays: 0,
  border: false,
  bonusPaid: false,
};

describe("rules", () => {
  it("follows the vacation table in force since 2023", () => {
    expect([1, 2, 3, 4, 5, 6, 10, 11, 15, 16, 20, 21, 31].map(vacationDays)).toEqual([12, 14, 16, 18, 20, 22, 22, 24, 24, 26, 26, 28, 32]);
  });

  it("counts whole years and the days of the current one", () => {
    expect(serviceOf("2024-03-15", "2026-12-07")).toEqual({ years: 2, days: 268 });
    expect(serviceOf("2024-03-15", "2026-03-14")).toEqual({ years: 1, days: 365 });
    expect(serviceOf("2024-02-29", "2025-02-28")).toEqual({ years: 1, days: 1 });
  });

  it("uses the minimum wage of the date and the zone", () => {
    expect(minimumWageOn("2026-12-07", false)).toBe(315.04);
    expect(minimumWageOn("2026-12-07", true)).toBe(440.87);
    expect(minimumWageOn("2027-02-01", false)).toBe(348.12);
  });
});

describe("settling", () => {
  it("pays the year's bonus, vacations and their premium on a resignation", () => {
    const result = settle(base);
    expect(result.daily).toBe(500);
    expect(result.integrated).toBe(526.03);
    expect(result.bonus).toEqual({ days: 341, amount: 7006.85, asked: true });
    expect(result.vacations).toEqual({ days: 11.75, amount: 5875 });
    expect(result.vacationBonus).toBe(1468.75);
    expect(result.seniority.amount).toBe(0);
    expect(result.threeMonths).toBe(0);
    expect(result.total).toBe(14350.6);
  });

  it("adds three months and the seniority premium on an unjustified dismissal", () => {
    const result = settle({ ...base, exit: "unjustified" });
    expect(result.seniority.amount).toBe(16405.48);
    expect(result.threeMonths).toBe(47342.7);
    expect(result.twentyDays).toBe(0);
    expect(result.total).toBe(78098.78);
  });

  it("adds twenty days per year when the worker leaves for the employer's fault", () => {
    expect(settle({ ...base, exit: "constructive" }).twentyDays).toBe(28765.91);
  });

  it("pays the seniority premium on a justified dismissal but not on an early resignation", () => {
    expect(settle({ ...base, exit: "justified" }).seniority.amount).toBe(16405.48);
    expect(settle({ ...base, start: "2010-01-10" }).seniority.amount).toBeGreaterThan(0);
  });

  it("caps the seniority premium at two minimum wages of the zone", () => {
    const general = settle({ ...base, monthly: 30000, exit: "justified" });
    expect(general.seniority).toMatchObject({ base: 630.08, capped: true });
    expect(settle({ ...base, monthly: 30000, exit: "justified", border: true }).seniority.base).toBe(881.74);
    expect(settle({ ...base, monthly: 6000, exit: "justified" }).seniority.base).toBe(315.04);
  });

  it("drops the bonus when December's was already paid", () => {
    expect(settle({ ...base, bonusPaid: true }).bonus.amount).toBe(0);
    expect(settle({ ...base, end: "2026-11-30", bonusPaid: true }).bonus.asked).toBe(false);
  });

  it("pays pending vacations, unpaid days and their premium", () => {
    const result = settle({ ...base, pendingDays: 14, unpaidDays: 5 });
    expect(result.pending).toEqual({ days: 14, amount: 7000 });
    expect(result.unpaid).toEqual({ days: 5, amount: 2500 });
    expect(result.vacationBonus).toBe(3218.75);
  });
});
