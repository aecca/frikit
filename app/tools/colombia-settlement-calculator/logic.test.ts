import { describe, expect, it } from "vitest";
import { days360, dismissalDays, minimumWageOn, premiumWindow, type SettlementInput, settle, transportOn, withinProbation } from "./logic";

const base: SettlementInput = {
  start: "2024-03-01",
  end: "2026-11-30",
  salary: 1750905,
  dismissed: false,
  contract: "indefinite",
  agreedEnd: null,
  unpaidDays: 0,
  vacationTaken: 30,
  premiumPaid: false,
};

describe("rules", () => {
  it("counts days in months of 30 days, with February and the 31st as day 30", () => {
    expect(days360("2026-01-01", "2026-12-31")).toBe(360);
    expect(days360("2026-07-01", "2026-12-31")).toBe(180);
    expect(days360("2026-02-01", "2026-02-28")).toBe(30);
    expect(days360("2026-01-31", "2026-02-01")).toBe(2);
    expect(days360("2026-03-10", "2026-03-10")).toBe(1);
    expect(days360("2026-03-10", "2026-03-09")).toBe(0);
  });

  it("uses the 2026 minimum wage and transport allowance of Decretos 1469 and 1470 de 2025", () => {
    expect(minimumWageOn("2026-06-15")).toBe(1750905);
    expect(transportOn("2026-06-15")).toEqual({ amount: 249095, upToMinimumWages: 2 });
  });

  it("asks about the premium in June and from 1 to 20 December (CST art. 306)", () => {
    expect(premiumWindow("2026-06-10")).toEqual({ payBy: "2026-06-30", asked: true, received: false });
    expect(premiumWindow("2026-05-31").asked).toBe(false);
    expect(premiumWindow("2026-12-20")).toEqual({ payBy: "2026-12-20", asked: true, received: false });
    expect(premiumWindow("2026-12-21")).toEqual({ payBy: "2026-12-20", asked: false, received: true });
  });

  it("fits a trial period only in the first two months (CST art. 78)", () => {
    expect(withinProbation(days360("2026-10-01", "2026-11-30"))).toBe(true);
    expect(withinProbation(days360("2026-10-01", "2026-12-01"))).toBe(false);
  });

  it("follows the article 64 table of Ley 789 de 2002", () => {
    expect(dismissalDays("2026-01-01", 360, 3000000, 1750905)).toBe(30);
    expect(dismissalDays("2023-06-16", 1260, 4000000, 1750905)).toBe(80);
    expect(dismissalDays("2020-01-01", 2340, 20000000, 1750905)).toBe(102.5);
  });

  it("keeps the Ley 50 de 1990 table for 10 years of service on 27 December 2002", () => {
    expect(dismissalDays("1990-05-02", 13139, 5000000, 1750905)).toBeCloseTo(45 + 40 * (13139 / 360 - 1), 10);
    expect(dismissalDays("1993-01-04", 12236, 5000000, 1750905)).toBeCloseTo(30 + 20 * (12236 / 360 - 1), 10);
  });
});

describe("settling", () => {
  it("adds the transport allowance to cesantías and the premium, not to vacation (Ley 1 de 1963 art. 7)", () => {
    const result = settle(base);
    expect(result.service).toBe(990);
    expect(result.allowance).toBe(249095);
    expect(result.base).toBe(2000000);
    expect(result.severance).toEqual({ days: 330, amount: 1833333 });
    expect(result.interest).toBe(201667);
    expect(result.premium).toEqual({ days: 150, amount: 833333, asked: false, paid: false, payBy: "2026-12-20" });
    expect(result.vacations).toEqual({ days: 11.25, amount: 656589 });
    expect(result.dismissal).toEqual({ days: 0, amount: 0 });
    expect(result.total).toBe(3524922);
  });

  it("leaves out the transport allowance above two minimum wages and pays the dismissal", () => {
    const result = settle({ ...base, start: "2023-06-16", end: "2026-12-15", salary: 4000000, dismissed: true, unpaidDays: 15, vacationTaken: 40 });
    expect(result.allowance).toBe(0);
    expect(result.severance).toEqual({ days: 345, amount: 3833333 });
    expect(result.interest).toBe(440833);
    expect(result.premium).toMatchObject({ days: 165, amount: 1833333, asked: true, paid: false });
    expect(result.vacations).toEqual({ days: 12.5, amount: 1666667 });
    expect(result.unpaid).toEqual({ days: 15, amount: 2000000, allowance: 0 });
    expect(result.dismissal).toEqual({ days: 80, amount: 10666667 });
    expect(result.total).toBe(3833333 + 440833 + 1833333 + 1666667 + 2000000 + 10666667);
  });

  it("drops the premium already paid in December", () => {
    expect(settle({ ...base, end: "2026-12-15", premiumPaid: true }).premium).toMatchObject({ days: 0, amount: 0, paid: true });
    expect(settle({ ...base, end: "2026-12-28" }).premium).toMatchObject({ days: 0, amount: 0, paid: true });
  });

  it("pays the salary left until the agreed end of a fixed-term contract", () => {
    const result = settle({ ...base, start: "2026-02-01", end: "2026-08-15", salary: 3000000, dismissed: true, contract: "fixed", agreedEnd: "2027-01-31" });
    expect(result.dismissal).toEqual({ days: 165, amount: 16500000 });
    expect(settle({ ...base, dismissed: true, contract: "fixed", agreedEnd: "2026-11-30" }).dismissal.amount).toBe(0);
    expect(settle({ ...base, dismissed: true, contract: "fixed" }).dismissal.amount).toBe(0);
  });

  it("pays unpaid days of salary and transport allowance", () => {
    expect(settle({ ...base, unpaidDays: 10 }).unpaid).toEqual({ days: 10, amount: 583635, allowance: 83032 });
  });

  it("flags the previous year's cesantías until their deposit deadline (Ley 50 de 1990 art. 99)", () => {
    expect(settle({ ...base, end: "2026-02-14" }).previousYear).toBe(true);
    expect(settle({ ...base, end: "2026-02-15" }).previousYear).toBe(false);
    expect(settle({ ...base, start: "2026-01-05", end: "2026-02-10" }).previousYear).toBe(false);
  });
});
