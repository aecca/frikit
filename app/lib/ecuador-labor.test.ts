import { describe, expect, it } from "vitest";
import { basicWageOn, basicWageSegments, bonusPeriod, expensesRebate, incomeTaxOf, netSalary, periodYearAt, upcomingYear } from "./ecuador-labor";

describe("Ecuador basic wage and bonus periods", () => {
  it("takes the basic wage in force on each day", () => {
    expect(basicWageOn("2025-06-01")).toBe(470);
    expect(basicWageOn("2026-12-09")).toBe(482);
    expect(basicWageOn("2027-01-01")).toBe(500);
    expect(basicWageSegments("2026-08-01", "2027-07-31")).toEqual([
      { from: "2026-08-01", to: "2026-12-31", wage: 482 },
      { from: "2027-01-01", to: "2027-07-31", wage: 500 },
    ]);
    expect(basicWageSegments("2026-03-01", "2026-11-30")).toEqual([{ from: "2026-03-01", to: "2026-11-30", wage: 482 }]);
  });

  it("runs the 13th from 1 December to 30 November, paid by 24 December (articles 111 and MDT-2019-199)", () => {
    expect(bonusPeriod("thirteenth", "sierra", 2026)).toEqual({ year: 2026, from: "2025-12-01", to: "2026-11-30", payBy: "2026-12-24" });
    expect(periodYearAt("thirteenth", "costa", "2026-11-30")).toBe(2026);
    expect(periodYearAt("thirteenth", "costa", "2026-12-01")).toBe(2027);
    expect(upcomingYear("thirteenth", "sierra", "2026-12-24")).toBe(2026);
    expect(upcomingYear("thirteenth", "sierra", "2026-12-25")).toBe(2027);
  });

  it("runs the 14th by region, with a leap February on the coast (article 113)", () => {
    expect(bonusPeriod("fourteenth", "sierra", 2027)).toEqual({ year: 2027, from: "2026-08-01", to: "2027-07-31", payBy: "2027-08-15" });
    expect(bonusPeriod("fourteenth", "costa", 2028)).toEqual({ year: 2028, from: "2027-03-01", to: "2028-02-29", payBy: "2028-03-15" });
    expect(upcomingYear("fourteenth", "sierra", "2026-08-15")).toBe(2026);
    expect(upcomingYear("fourteenth", "sierra", "2026-08-16")).toBe(2027);
    expect(upcomingYear("fourteenth", "costa", "2026-12-09")).toBe(2027);
  });
});

describe("Ecuador income tax", () => {
  it("applies the 2026 SRI table on the income over each bracket", () => {
    expect(incomeTaxOf(12208, "2026-06-01").tax).toBe(0);
    expect(incomeTaxOf(15549, "2026-06-01").tax).toBe(167.05);
    expect(incomeTaxOf(32598, "2026-06-01")).toEqual({ year: 2026, bracket: { over: 26700, baseTax: 1412, rate: 15 }, tax: 2296.7 });
    expect(incomeTaxOf(130392, "2026-06-01").tax).toBe(32133.32);
  });

  it("caps the personal expenses rebate at the baskets for the dependents", () => {
    expect(expensesRebate(5000, 2, false, "2026-06-01")).toMatchObject({ basket: 821.8, baskets: 11, limit: 9039.8, counted: 5000, rebate: 900 });
    expect(expensesRebate(20000, 0, false, "2026-06-01")).toMatchObject({ baskets: 7, limit: 5752.6, counted: 5752.6, rebate: 1035.47 });
    expect(expensesRebate(20000, 9, false, "2026-06-01")).toMatchObject({ baskets: 20, limit: 16436 });
    expect(expensesRebate(20000, 0, true, "2026-06-01")).toMatchObject({ baskets: 100, limit: 82180, counted: 20000, rebate: 3600 });
  });
});

describe("Ecuador net salary", () => {
  it("takes only the IESS contribution below the taxable income", () => {
    expect(netSalary({ gross: 1000, date: "2026-06-15" })).toMatchObject({
      gross: 1000,
      deductions: [
        { concept: "iess", amount: 94.5, rate: 9.45 },
        { concept: "incomeTax", amount: 0, rate: 0 },
      ],
      totalDeductions: 94.5,
      net: 905.5,
      incomeTax: { taxableIncome: 10866, tax: 0, due: 0, monthly: 0 },
    });
  });

  it("projects the year without the 13th and 14th and divides the tax by 11 (RLRTI article 104)", () => {
    expect(netSalary({ gross: 3000, date: "2026-06-15" })).toEqual({
      date: "2026-06-15",
      gross: 3000,
      deductions: [
        { concept: "iess", amount: 283.5, rate: 9.45 },
        { concept: "incomeTax", amount: 208.79, rate: 6.96 },
      ],
      totalDeductions: 492.29,
      net: 2507.71,
      incomeTax: {
        year: 2026,
        taxableIncome: 32598,
        bracket: { over: 26700, baseTax: 1412, rate: 15 },
        tax: 2296.7,
        expenses: { basket: 821.8, basketYear: 2026, baskets: 7, limit: 5752.6, counted: 0, rate: 18, rebate: 0 },
        due: 2296.7,
        monthly: 208.79,
        months: 11,
        firstMonth: 2,
        withheld: true,
      },
    });
  });

  it("lowers the withholding with the projected personal expenses", () => {
    const result = netSalary({ gross: 3000, expenses: 5000, dependents: 2, date: "2026-06-15" });
    expect(result.incomeTax).toMatchObject({ due: 1396.7, monthly: 126.97, expenses: { rebate: 900 } });
    expect(result.net).toBe(2589.53);
  });

  it("never takes the rebate below zero tax", () => {
    expect(netSalary({ gross: 1500, expenses: 6000, date: "2026-06-15" }).incomeTax).toMatchObject({
      taxableIncome: 16299,
      tax: 242,
      expenses: { counted: 5752.6, rebate: 242 },
      due: 0,
      monthly: 0,
    });
  });

  it("withholds nothing in January", () => {
    const january = netSalary({ gross: 3000, date: "2026-01-20" });
    expect(january.deductions[1]).toEqual({ concept: "incomeTax", amount: 0, rate: 0 });
    expect(january.incomeTax).toMatchObject({ monthly: 208.79, withheld: false });
    expect(january.net).toBe(2716.5);
  });

  it("reaches the top bracket of 37 %", () => {
    expect(netSalary({ gross: 12000, date: "2026-09-01" })).toMatchObject({
      deductions: [{ amount: 1134 }, { amount: 2921.21 }],
      incomeTax: { taxableIncome: 130392, bracket: { rate: 37 }, tax: 32133.32 },
    });
  });

  it("treats a missing or broken gross as zero", () => {
    expect(netSalary({ gross: Number.NaN, date: "2026-06-15" })).toMatchObject({ gross: 0, totalDeductions: 0, net: 0 });
    expect(netSalary({ gross: -10, date: "2026-06-15" }).net).toBe(0);
  });
});
