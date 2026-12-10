import { describe, expect, it } from "vitest";
import { inssOn, irrfOn, thirteenthMonths } from "~/lib/brazil-labor";
import { hiredOn, startsAfter, thirteenth } from "./logic";

const year = 2026;

function run(input: Partial<Parameters<typeof thirteenth>[0]>) {
  return thirteenth({ year, start: null, salary: 3000, variable: 0, dependents: 0, ...input });
}

describe("months of the 13th salary", () => {
  it("counts a month with 15 days or more of work, like the Ministério do Trabalho examples (Lei 4.090 art. 1 §2º)", () => {
    expect(thirteenthMonths("2026-05-10", "2026-12-31")).toBe(8);
    expect(thirteenthMonths("2026-01-15", "2026-12-31")).toBe(12);
    expect(thirteenthMonths("2026-01-17", "2026-12-31")).toBe(12);
    expect(thirteenthMonths("2026-01-18", "2026-12-31")).toBe(11);
  });

  it("counts the advance of someone hired in the year only with more than 15 days (Decreto 10.854 art. 78 §4º)", () => {
    expect(run({ start: "2026-06-15" })).toMatchObject({ months: 7, first: { months: 6, amount: 750 } });
    expect(run({ start: "2026-06-16" })).toMatchObject({ months: 7, first: { months: 5, amount: 625 } });
    expect(run({ start: "2026-06-17" })).toMatchObject({ months: 6, first: { months: 5, amount: 625 } });
    expect(run({ start: "2026-01-01" })).toMatchObject({ months: 12, gross: 3000, first: { months: 11, amount: 1375 }, second: { amount: 1376.4 } });
  });

  it("tells a start in the year from one before it or after it", () => {
    expect(hiredOn(year, null)).toBeNull();
    expect(hiredOn(year, "2020-03-01")).toBeNull();
    expect(hiredOn(year, "2025-12-31")).toBeNull();
    expect(hiredOn(year, "2026-01-01")).toBe("2026-01-01");
    expect(hiredOn(year, "2026-03-01")).toBe("2026-03-01");
    expect(startsAfter(year, "2026-12-31")).toBe(false);
    expect(startsAfter(year, "2027-01-01")).toBe(true);
  });
});

describe("taxes on the 13th salary", () => {
  it("takes INSS by bands up to the ceiling", () => {
    expect(inssOn(3000)).toBeCloseTo(248.6, 2);
    expect(inssOn(6000)).toBeCloseTo(641.51, 2);
    expect(inssOn(8475.55)).toBeCloseTo(988.09, 2);
    expect(inssOn(20000)).toBeCloseTo(988.09, 2);
  });

  it("withholds IRRF by the 2026 table, less the reduction of Lei 15.270", () => {
    expect(irrfOn(6000, 649.6)).toBe(382.88);
    expect(irrfOn(6000, 0)).toBe(394.54);
    expect(irrfOn(7607.2, 0)).toBe(1016.27);
    expect(irrfOn(5000, 0)).toBe(0);
    expect(irrfOn(4000, 0)).toBe(0);
  });
});

describe("thirteenth", () => {
  it("pays half by November 30 with no deductions and the rest by December 20 (Lei 4.749 arts. 1 and 2)", () => {
    expect(run({})).toEqual({
      year,
      months: 12,
      gross: 3000,
      first: { months: 12, amount: 1500, payBy: "2026-11-30" },
      second: { amount: 1251.4, payBy: "2026-12-20" },
      inss: 248.6,
      irrf: 0,
      net: 2751.4,
    });
  });

  it("takes INSS and IRRF on the whole 13th salary from the second installment", () => {
    expect(run({ salary: 6000 })).toMatchObject({ gross: 6000, inss: 641.51, irrf: 385.1, net: 4973.39, first: { amount: 3000 }, second: { amount: 1973.39 } });
  });

  it("takes dependents off the income tax base", () => {
    expect(run({ salary: 6000, dependents: 2 })).toMatchObject({ irrf: 280.83, net: 5077.66 });
  });

  it("adds the average variable pay to the salary", () => {
    expect(run({ salary: 2500, variable: 500 })).toEqual(run({ salary: 3000 }));
  });

  it("pays twelfths to someone hired in the year", () => {
    expect(run({ start: "2026-06-10" })).toEqual({
      year,
      months: 7,
      gross: 1750,
      first: { months: 6, amount: 750, payBy: "2026-11-30" },
      second: { amount: 866.81, payBy: "2026-12-20" },
      inss: 133.19,
      irrf: 0,
      net: 1616.81,
    });
  });

  it("owes nothing when no month reaches 15 days", () => {
    expect(run({ start: "2026-12-20" })).toMatchObject({ months: 0, gross: 0, first: { amount: 0 }, second: { amount: 0 }, net: 0 });
    expect(run({ start: "2027-02-01" })).toMatchObject({ months: 0, gross: 0, net: 0 });
  });
});
