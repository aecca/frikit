import { describe, expect, it } from "vitest";
import { sellableDays, vacationDays, vacationPay } from "./logic";

function run(input: Partial<Parameters<typeof vacationPay>[0]>) {
  return vacationPay({ salary: 3000, variable: 0, absences: 0, soldDays: 0, advance: false, dependents: 0, start: null, ...input });
}

describe("vacation days", () => {
  it("cuts the days by unjustified absences (CLT art. 130)", () => {
    expect([0, 5, 6, 14, 15, 23, 24, 32, 33].map(vacationDays)).toEqual([30, 30, 24, 24, 18, 18, 12, 12, 0]);
  });

  it("lets the worker sell a third of them (CLT art. 143)", () => {
    expect([30, 24, 18, 12].map(sellableDays)).toEqual([10, 8, 6, 4]);
  });
});

describe("vacationPay", () => {
  it("pays the month's salary plus a third (Constituição art. 7 XVII)", () => {
    expect(run({})).toEqual({
      days: 30,
      restDays: 30,
      soldDays: 0,
      vacation: 3000,
      bonus: 1000,
      abono: 0,
      abonoBonus: 0,
      advance: 0,
      inss: 368.6,
      irrf: 0,
      total: 3631.4,
      start: null,
      end: null,
      payBy: null,
    });
  });

  it("pays fewer days after absences", () => {
    expect(run({ absences: 10 })).toMatchObject({ days: 24, restDays: 24, vacation: 2400, bonus: 800, inss: 272.6, total: 2927.4 });
  });

  it("pays sold days plus a third with no INSS (Lei 8.212 art. 28 §9º e.6)", () => {
    expect(run({ soldDays: 10 })).toMatchObject({ restDays: 20, vacation: 2000, bonus: 666.67, abono: 1000, abonoBonus: 333.33, inss: 215.69, irrf: 0, total: 3784.31 });
  });

  it("taxes the vacation and the third on the abono, but not the abono", () => {
    expect(run({ salary: 8000, soldDays: 10 })).toMatchObject({ vacation: 5333.33, bonus: 1777.78, abono: 2666.67, abonoBonus: 888.89, inss: 797.07, irrf: 1072.08, total: 8797.52 });
  });

  it("adds the first 13th installment with no deductions when asked for (Lei 4.749 art. 2 §2º)", () => {
    expect(run({ salary: 8000, soldDays: 10, advance: true })).toMatchObject({ advance: 4000, inss: 797.07, irrf: 1072.08, total: 12797.52 });
  });

  it("takes dependents off the income tax base", () => {
    expect(run({ salary: 6000 })).toMatchObject({ inss: 921.51, irrf: 1037.85 });
    expect(run({ salary: 6000, dependents: 1 })).toMatchObject({ inss: 921.51, irrf: 985.72 });
  });

  it("adds the average variable pay to the salary (CLT art. 142)", () => {
    expect(run({ salary: 2500, variable: 500 })).toEqual(run({ salary: 3000 }));
  });

  it("pays 2 days before the vacation starts (CLT art. 145)", () => {
    expect(run({ soldDays: 10, start: "2027-01-04" })).toMatchObject({ start: "2027-01-04", end: "2027-01-23", payBy: "2027-01-02" });
    expect(run({ start: "2026-03-01" })).toMatchObject({ end: "2026-03-30", payBy: "2026-02-27" });
  });
});
