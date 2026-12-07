import { describe, expect, it } from "vitest";
import { balanceDays, noticeDays, settle, type TerminationInput, thirteenths, vacationMonths } from "./logic";

const base: TerminationInput = {
  start: "2024-03-10",
  end: "2026-12-07",
  salary: 3000,
  variable: 0,
  reason: "dismissal",
  notice: "paid",
  fgts: 5000,
  expiredDays: 0,
  doubleDays: 0,
};

describe("rules", () => {
  it("adds three days of notice per full year, up to 90", () => {
    expect(noticeDays("2024-03-10", "2026-12-07")).toBe(36);
    expect(noticeDays("2026-01-05", "2026-12-07")).toBe(30);
    expect(noticeDays("2000-01-01", "2026-12-07")).toBe(90);
  });

  it("pays the days of the last month, a full month as 30", () => {
    expect(balanceDays("2024-03-10", "2026-12-07")).toBe(7);
    expect(balanceDays("2025-01-01", "2026-02-28")).toBe(30);
    expect(balanceDays("2026-11-10", "2026-11-29")).toBe(20);
  });

  it("counts a month for the 13th from 15 days worked, across the notice", () => {
    expect(thirteenths("2024-03-10", "2026-12-07", "2027-01-12")).toEqual([{ year: 2026, months: 12 }]);
    expect(thirteenths("2024-03-10", "2026-12-07", "2027-01-20")).toEqual([
      { year: 2026, months: 12 },
      { year: 2027, months: 1 },
    ]);
    expect(thirteenths("2024-03-10", "2026-12-22", "2026-12-22")).toEqual([]);
    expect(thirteenths("2025-06-02", "2026-08-14", "2026-08-14")).toEqual([{ year: 2026, months: 7 }]);
  });

  it("counts vacation months of the current period, a month from 15 days", () => {
    expect(vacationMonths("2024-03-10", "2026-12-07", "2027-01-12")).toBe(10);
    expect(vacationMonths("2025-06-02", "2026-08-14", "2026-08-14")).toBe(2);
    expect(vacationMonths("2025-01-01", "2025-12-31", "2025-12-31")).toBe(12);
  });
});

describe("settling", () => {
  it("pays notice, 13th, vacations and the 40% fine on a dismissal", () => {
    const result = settle(base);
    expect(result.projected).toBe("2027-01-12");
    expect(result.balance).toEqual({ days: 7, amount: 700 });
    expect(result.notice).toEqual({ days: 36, amount: 3600, full: 36 });
    expect(result.thirteenth).toEqual([{ year: 2026, months: 12, amount: 3000 }]);
    expect(result.vacations).toEqual({ months: 10, amount: 3333.33 });
    expect(result.fine).toEqual({ rate: 0.4, amount: 2233.6, missing: false });
    expect(result.total).toBe(12866.93);
  });

  it("halves the notice and the fine on an agreement", () => {
    const result = settle({ ...base, reason: "agreement" });
    expect(result.notice.amount).toBe(1800);
    expect(result.projected).toBe("2026-12-25");
    expect(result.vacations.months).toBe(10);
    expect(result.fine.amount).toBe(1088);
    expect(result.total).toBe(9921.33);
  });

  it("discounts the notice a resigning worker did not serve", () => {
    const resignation = { ...base, start: "2025-06-02", end: "2026-08-14", salary: 2000, reason: "resignation" as const, fgts: null };
    expect(settle({ ...resignation, notice: "worked" }).total).toBe(2544.44);
    const unserved = settle(resignation);
    expect(unserved.discount).toBe(2000);
    expect(unserved.total).toBe(544.44);
    expect(unserved.fine.missing).toBe(false);
  });

  it("pays only the balance and expired vacations on a dismissal for cause", () => {
    const result = settle({ ...base, start: "2025-06-02", end: "2026-08-14", salary: 2000, reason: "cause", expiredDays: 30 });
    expect(result.thirteenth).toEqual([]);
    expect(result.vacations.amount).toBe(0);
    expect(result.expired.amount).toBe(2666.67);
    expect(result.total).toBe(3600);
  });

  it("doubles vacations that passed their deadline", () => {
    expect(settle({ ...base, reason: "cause", expiredDays: 30, doubleDays: 30 }).expired.amount).toBe(8000);
  });

  it("closes a trial contract without notice or fine", () => {
    const result = settle({ ...base, start: "2026-09-01", end: "2026-11-29", salary: 2500, reason: "term" });
    expect(result.notice.amount).toBe(0);
    expect(result.balance.amount).toBe(2416.67);
    expect(result.thirteenth).toEqual([{ year: 2026, months: 3, amount: 625 }]);
    expect(result.vacations.amount).toBe(833.33);
    expect(result.fine.amount).toBe(0);
    expect(result.total).toBe(3875);
  });

  it("leaves the fine out until the FGTS balance is known", () => {
    expect(settle({ ...base, fgts: null }).fine).toEqual({ rate: 0.4, amount: 0, missing: true });
  });
});
