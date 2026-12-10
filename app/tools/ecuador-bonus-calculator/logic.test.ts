import { describe, expect, it } from "vitest";
import { calculateBonus, paymentOptions } from "./logic";

const thirteenth = { bonus: "thirteenth" as const, region: "sierra" as const, year: 2026, mode: "accumulated" as const, start: null, end: null, pay: 800 };

const fourteenth = { ...thirteenth, bonus: "fourteenth" as const, year: 2027, pay: 0 };

describe("Ecuador 13th and 14th salary", () => {
  it("pays a full month's pay as the 13th for a whole period (article 111)", () => {
    expect(calculateBonus(thirteenth)).toMatchObject({
      period: { from: "2025-12-01", to: "2026-11-30", payBy: "2026-12-24" },
      time: { months: 12, days: 0 },
      worked: true,
      leaves: false,
      wage: null,
      accumulated: 800,
      total: 800,
    });
  });

  it("prorates the 13th by whole months and loose days from the start date", () => {
    const result = calculateBonus({ ...thirteenth, start: "2026-03-15" });
    expect(result).toMatchObject({ from: "2026-03-15", time: { months: 8, days: 17 }, accumulated: 571.11 });
    expect(calculateBonus({ ...thirteenth, start: "2026-03-15", mode: "monthly" })).toMatchObject({
      parts: [{ from: "2026-03-15", to: "2026-11-30", perMonth: 66.67, amount: 571.11 }],
      total: 571.11,
    });
  });

  it("pays the 14th with the basic wage of the payment day, or a twelfth of each month's when paid monthly (article 113)", () => {
    expect(calculateBonus(fourteenth)).toMatchObject({
      period: { from: "2026-08-01", to: "2027-07-31", payBy: "2027-08-15" },
      wage: 500,
      paidOn: "2027-08-15",
      accumulated: 500,
      total: 500,
    });
    expect(calculateBonus({ ...fourteenth, mode: "monthly" })).toMatchObject({
      parts: [
        { from: "2026-08-01", to: "2026-12-31", perMonth: 40.17, amount: 200.83 },
        { from: "2027-01-01", to: "2027-07-31", perMonth: 41.67, amount: 291.67 },
      ],
      total: 492.5,
    });
  });

  it("pays the part worked with the basic wage of the last day to someone who leaves", () => {
    expect(calculateBonus({ ...fourteenth, region: "costa", year: 2026, end: "2025-10-20" })).toMatchObject({
      period: { from: "2025-03-01", to: "2026-02-28", payBy: "2026-03-15" },
      time: { months: 7, days: 20 },
      leaves: true,
      paidOn: "2025-10-20",
      wage: 470,
      accumulated: 300.28,
    });
  });

  it("owes nothing when the dates fall outside the period", () => {
    expect(calculateBonus({ ...thirteenth, start: "2026-12-01" })).toMatchObject({ worked: false, accumulated: 0, parts: [], total: 0 });
    expect(calculateBonus({ ...fourteenth, end: "2026-07-31" })).toMatchObject({ worked: false, total: 0 });
  });

  it("offers the last and the next payment", () => {
    expect(paymentOptions("thirteenth", "sierra", "2026-12-09").map((option) => option.payBy)).toEqual(["2025-12-24", "2026-12-24"]);
    expect(paymentOptions("fourteenth", "costa", "2026-12-09").map((option) => option.payBy)).toEqual(["2026-03-15", "2027-03-15"]);
    expect(paymentOptions("fourteenth", "sierra", "2026-08-10").map((option) => option.payBy)).toEqual(["2025-08-15", "2026-08-15"]);
  });
});
