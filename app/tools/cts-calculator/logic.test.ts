import { describe, expect, it } from "vitest";
import { calculateCts, periodOf, previousPeriod, timeWorked, upcomingPeriod } from "./logic";

describe("periods", () => {
  it("covers the six months before each deposit", () => {
    expect(periodOf("may", 2027)).toEqual({
      deposit: "may",
      year: 2027,
      from: "2026-11-01",
      to: "2027-04-30",
      payBy: "2027-05-17",
      gratification: "december",
      gratificationYear: 2026,
    });
    expect(periodOf("november", 2026)).toMatchObject({ from: "2026-05-01", to: "2026-10-31", gratification: "july", gratificationYear: 2026 });
  });

  it("moves a deadline on a weekend to Monday", () => {
    expect(periodOf("may", 2026).payBy).toBe("2026-05-15");
    expect(periodOf("november", 2026).payBy).toBe("2026-11-16");
    expect(periodOf("may", 2027).payBy).toBe("2027-05-17");
  });

  it("picks the next deposit that has not passed", () => {
    expect(upcomingPeriod("2026-05-15")).toEqual(periodOf("may", 2026));
    expect(upcomingPeriod("2026-05-16")).toEqual(periodOf("november", 2026));
    expect(upcomingPeriod("2026-11-16")).toEqual(periodOf("november", 2026));
    expect(upcomingPeriod("2026-11-17")).toEqual(periodOf("may", 2027));
    expect(previousPeriod(periodOf("may", 2027))).toEqual(periodOf("november", 2026));
    expect(previousPeriod(periodOf("november", 2026))).toEqual(periodOf("may", 2026));
  });

  it("counts whole months and the days of the first month", () => {
    const november = periodOf("november", 2026);
    expect(timeWorked(null, november)).toEqual({ months: 6, days: 0 });
    expect(timeWorked("2026-06-15", november)).toEqual({ months: 4, days: 16 });
    expect(timeWorked("2026-07-01", november)).toEqual({ months: 4, days: 0 });
    expect(timeWorked("2026-10-20", november)).toEqual({ months: 0, days: 12 });
    expect(timeWorked("2026-11-02", november)).toEqual({ months: 0, days: 0 });
    expect(timeWorked("2027-01-10", periodOf("may", 2027))).toEqual({ months: 3, days: 22 });
  });
});

describe("calculateCts", () => {
  const period = periodOf("may", 2026);

  it("adds a sixth of the gratification to the computable pay", () => {
    expect(
      calculateCts({ period, salary: 2000, family: true, variable: 0, gratification: 2113, months: 6, days: 0, regime: "general" }),
    ).toEqual({ allowance: 113, sixth: 352.17, computable: 2465.17, months: 6, days: 0, owed: true, byMonths: 1232.59, byDays: 0, total: 1232.59 });
  });

  it("takes the family allowance from the minimum wage at the end of the period", () => {
    const base = { salary: 2000, family: true, variable: 0, gratification: 0, months: 6, days: 0, regime: "general" as const };
    expect(calculateCts({ ...base, period: periodOf("may", 2026) }).allowance).toBe(113);
    expect(calculateCts({ ...base, period: periodOf("november", 2026) }).allowance).toBe(123);
  });

  it("counts days by thirtieths and halves it in a small company", () => {
    expect(
      calculateCts({ period, salary: 1800, family: false, variable: 0, gratification: 600, months: 4, days: 16, regime: "small" }),
    ).toMatchObject({ computable: 1900, byMonths: 316.67, byDays: 42.22, total: 358.89 });
  });

  it("owes nothing before the first month or in a micro company", () => {
    const base = { period, salary: 2000, family: false, variable: 0, gratification: 0, regime: "general" as const };
    expect(calculateCts({ ...base, months: 0, days: 12 })).toMatchObject({ owed: false, total: 0 });
    expect(calculateCts({ ...base, months: 6, days: 0, regime: "micro" }).total).toBe(0);
  });
});
