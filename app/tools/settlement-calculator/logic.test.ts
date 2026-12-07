import { describe, expect, it } from "vitest";
import { calendarTime, completeMonths, periodAt, type SettlementInput, serviceTime, settle } from "./logic";

const base: SettlementInput = {
  start: "2025-01-01",
  end: "2026-11-20",
  salary: 2000,
  family: false,
  variable: 0,
  regime: "general",
  health: "essalud",
  reason: "resignation",
  contractEnd: null,
  pendingDays: 0,
  expiredDays: 0,
  paid: false,
};

describe("counting time", () => {
  it("counts service from the start date, with the last day included", () => {
    expect(serviceTime("2025-01-01", "2026-11-20")).toEqual({ months: 22, days: 20 });
    expect(serviceTime("2023-03-15", "2026-11-20")).toEqual({ months: 44, days: 6 });
    expect(serviceTime("2025-01-01", "2025-12-31")).toEqual({ months: 12, days: 0 });
    expect(serviceTime("2026-01-31", "2026-03-30")).toEqual({ months: 2, days: 0 });
    expect(serviceTime("2026-05-10", "2026-05-01")).toEqual({ months: 0, days: 0 });
  });

  it("counts calendar months the way the CTS deposit does", () => {
    expect(calendarTime("2026-06-10", "2026-10-31")).toEqual({ months: 4, days: 21 });
    expect(calendarTime("2026-05-01", "2026-10-31")).toEqual({ months: 6, days: 0 });
    expect(calendarTime("2026-05-20", "2026-09-10")).toEqual({ months: 3, days: 22 });
    expect(calendarTime("2026-11-01", "2026-11-20")).toEqual({ months: 0, days: 20 });
  });

  it("counts only whole calendar months for the gratification", () => {
    expect(completeMonths("2026-07-01", "2026-11-20")).toBe(4);
    expect(completeMonths("2026-07-01", "2026-11-30")).toBe(5);
    expect(completeMonths("2026-07-02", "2026-11-30")).toBe(4);
    expect(completeMonths("2026-07-01", "2026-07-10")).toBe(0);
  });

  it("finds the CTS period of the last day", () => {
    expect(periodAt("2026-11-20")).toMatchObject({ from: "2026-11-01", to: "2027-04-30" });
    expect(periodAt("2026-03-02")).toMatchObject({ from: "2025-11-01", to: "2026-04-30" });
    expect(periodAt("2026-07-10")).toMatchObject({ from: "2026-05-01", to: "2026-10-31" });
  });
});

describe("settling", () => {
  it("pays CTS, gratification, bonus and vacations on a resignation", () => {
    const result = settle(base);
    expect(result.service).toEqual({ months: 22, days: 20 });
    expect(result.cts).toEqual({ amount: 111.11, time: { months: 0, days: 20 }, sixth: 0 });
    expect(result.gratification).toEqual({ amount: 1333.33, months: 4, bonus: 120 });
    expect(result.vacations).toEqual({ amount: 1777.78, time: { months: 10, days: 20 } });
    expect(result.severance).toBe(0);
    expect(result.pendingKind).toBeNull();
    expect(result.total).toBe(3342.22);
  });

  it("adds a year and a half of pay per year after an arbitrary dismissal", () => {
    const result = settle({ ...base, reason: "dismissal" });
    expect(result.severance).toBe(5666.67);
    expect(result.total).toBe(9008.89);
  });

  it("caps the dismissal at twelve salaries", () => {
    expect(settle({ ...base, start: "2010-01-01", reason: "dismissal" }).severance).toBe(24000);
  });

  it("pays the months left on a fixed-term contract", () => {
    const result = settle({ ...base, start: "2026-01-01", end: "2026-06-15", reason: "dismissal", contractEnd: "2026-12-31" });
    expect(result.severance).toBe(19600);
  });

  it("pays no dismissal during the trial period", () => {
    const result = settle({ ...base, start: "2026-10-01", reason: "dismissal" });
    expect(result.probation).toBe(true);
    expect(result.severance).toBe(0);
  });

  it("pays nothing before a month of service", () => {
    const result = settle({ ...base, start: "2026-11-01" });
    expect(result.eligible).toBe(false);
    expect(result.total).toBe(0);
  });

  it("asks about the December gratification in its first fortnight", () => {
    const unpaid = settle({ ...base, end: "2026-12-07" });
    expect(unpaid.pendingKind).toBe("december");
    expect(unpaid.gratification).toEqual({ amount: 1666.67, months: 5, bonus: 150 });
    expect(unpaid.cts).toEqual({ amount: 205.56, time: { months: 1, days: 7 }, sixth: 0 });
    expect(unpaid.total).toBe(3894.45);

    const paid = settle({ ...base, end: "2026-12-07", paid: true });
    expect(paid.pendingKind).toBe("december");
    expect(paid.gratification.amount).toBe(0);
    expect(paid.cts).toEqual({ amount: 239.81, time: { months: 1, days: 7 }, sixth: 333.33 });
    expect(paid.total).toBe(2112.03);

    expect(settle({ ...base, end: "2026-12-20" }).gratification.amount).toBe(0);
  });

  it("owes the July gratification when the job ends before it is paid", () => {
    const result = settle({ ...base, end: "2026-07-10" });
    expect(result.pendingKind).toBe("july");
    expect(result.july).toEqual({ amount: 2000, bonus: 180 });
    expect(result.gratification.amount).toBe(0);
    expect(result.cts).toEqual({ amount: 388.89, time: { months: 2, days: 10 }, sixth: 0 });
    expect(result.total).toBe(3624.45);
    expect(settle({ ...base, end: "2026-07-10", paid: true }).july).toBeNull();
  });

  it("owes the last CTS deposit when the job ends before it is due", () => {
    const result = settle({ ...base, end: "2026-05-10" });
    expect(result.pendingKind).toBe("may");
    expect(result.previousCts?.amount).toBe(1166.67);
    expect(result.total).toBe(3397.79);
    expect(settle({ ...base, end: "2026-05-10", paid: true }).previousCts).toBeNull();
  });

  it("halves benefits in a small company and uses its own dismissal scale", () => {
    const result = settle({ ...base, start: "2023-03-15", salary: 1500, family: true, regime: "small", reason: "dismissal" });
    expect(result.computable).toBe(1623);
    expect(result.vacations.amount).toBe(554.53);
    expect(result.gratification).toEqual({ amount: 541, months: 4, bonus: 48.69 });
    expect(result.cts.amount).toBe(45.08);
    expect(result.severance).toBe(3967.33);
    expect(result.total).toBe(5156.63);
  });

  it("gives a microenterprise only vacations and its dismissal scale", () => {
    const result = settle({ ...base, regime: "micro", reason: "dismissal" });
    expect(result.cts.amount).toBe(0);
    expect(result.gratification.amount).toBe(0);
    expect(result.vacations.amount).toBe(888.89);
    expect(result.severance).toBe(1222.22);
  });

  it("pays pending vacations and doubles the expired ones", () => {
    const result = settle({ ...base, pendingDays: 30, expiredDays: 15 });
    expect(result.pending).toEqual({ days: 30, amount: 2000 });
    expect(result.expired).toEqual({ days: 15, amount: 1000 });
    expect(settle({ ...base, pendingDays: 10, expiredDays: 40 }).expired.days).toBe(10);
  });

  it("pays a whole year of vacations when the job ends on the anniversary", () => {
    expect(settle({ ...base, end: "2025-12-31" }).vacations).toEqual({ amount: 2000, time: { months: 12, days: 0 } });
  });
});
