import { describe, expect, it, vi } from "vitest";
import { calculateNetSalary } from "~/lib/argentina-labor";
import { bonusOf, calculateSalary, childShares, salaryToCsv, yearlyAmount, yearlyNetSalary } from "./logic";

vi.hoisted(() => vi.setSystemTime(new Date("2026-12-08T12:00:00Z")));

describe("salary-calculator LATAM logic", () => {
  it("calculates Peru 5th-category IR, AFP/ONP, gratificaciones, and CTS", () => {
    const pe = calculateSalary({ country: "PE", grossMonthly: 5000, pePension: "afp" });
    expect(pe.netMonthly).toBeLessThan(5000);
    expect(pe.netMonthly).toBeGreaterThan(3900);
    expect(pe.deductions[0].amount).toBeCloseTo(568.5, 1);
    expect(pe.deductions[1].amount * 12).toBeCloseTo(27_500 * 0.08 + (70_900 - 38_500 - 27_500) * 0.14, 1);
    expect(pe.annualBonuses).toBeGreaterThan(15000);
  });

  it("calculates net salaries across Mexico, Colombia, Brazil, and Chile", () => {
    for (const country of ["MX", "CO", "BR", "CL"] as const) {
      const res = calculateSalary({ country, grossMonthly: country === "CO" ? 6_000_000 : country === "CL" ? 1_800_000 : 15_000 });
      expect(res.netMonthly).toBeGreaterThan(0);
      expect(res.netMonthly).toBeLessThan(res.grossMonthly);
      expect(res.totalDeductions).toBeGreaterThan(0);
      expect(res.annualBonuses).toBeGreaterThan(0);
    }
  });

  it("takes twelve times the month for the year where the rules don't change during it", () => {
    const mx = calculateSalary({ country: "MX", grossMonthly: 25_000 });
    expect(mx.deductions.map(yearlyAmount)).toEqual(mx.deductions.map((item) => item.amount * 12));
    expect(yearlyNetSalary(mx)).toBe(mx.netMonthly * 12);
  });
});

describe("salary-calculator in Argentina", () => {
  it("withholds 11% for pension, 3% for PAMI and 3% for health insurance, and adds the twelve months and the SAC for the year", () => {
    const ar = calculateSalary({ country: "AR", grossMonthly: 2_000_000, date: "2026-03-15" });
    expect(ar.currency).toBe("ARS");
    expect(ar.deductions).toEqual([
      { key: "Jubilación", rate: 11, amount: 220_000, pct: 11, annual: 2_640_000 },
      { key: "PAMI", rate: 3, amount: 60_000, pct: 3, annual: 720_000 },
      { key: "Obra social", rate: 3, amount: 60_000, pct: 3, annual: 720_000 },
      { key: "Ganancias", amount: 0, pct: 0, annual: 0 },
    ]);
    expect(ar).toMatchObject({ totalDeductions: 340_000, netMonthly: 1_660_000, effectiveDiscountPct: 17, annualNetSalary: 19_920_000 });
    expect(ar).toMatchObject({ annualGross: 26_000_000, annualBonuses: 1_660_000, annualNet: 21_580_000, bonusBreakdownLabel: "Aguinaldo (SAC) neto de aportes" });
    expect(yearlyNetSalary(ar)).toBe(19_920_000);
    expect(ar.notes).toEqual([{ kind: "withholding", period: "2026-03-01" }, { kind: "exclusions" }]);
  });

  it("takes contributions on the minimum base when the pay is below it, and none without pay", () => {
    const low = calculateSalary({ country: "AR", grossMonthly: 100_000, date: "2026-01-20" });
    expect(low.deductions.map((item) => item.amount)).toEqual([12_940.83, 3_529.32, 3_529.32, 0]);
    expect(low.netMonthly).toBe(80_000.53);
    expect(low.notes).toContainEqual({ kind: "minimumBase", amount: 117_643.93 });
    const none = calculateSalary({ country: "AR", grossMonthly: 0, date: "2026-01-20" });
    expect(none).toMatchObject({ netMonthly: 0, totalDeductions: 0, annualNet: 0, annualBonuses: 0, annualNetSalary: 0 });
    expect(none.deductions.map((item) => [item.amount, item.annual])).toEqual([[0, 0], [0, 0], [0, 0], [0, 0]]);
    expect(none.notes?.map((note) => note.kind)).toEqual(["withholding", "exclusions"]);
  });

  it("caps the contributions at each month's maximum base and adds the year's Ganancias as ARCA works it out by December", () => {
    const high = calculateSalary({ country: "AR", grossMonthly: 6_000_000, date: "2026-12-10" });
    expect(high.deductions.slice(0, 3).map((item) => item.amount)).toEqual([546_390.23, 149_015.52, 149_015.52]);
    expect(high.deductions[0].annual).toBeCloseTo(53_077_101.37 * 0.11, 0);
    expect(high.deductions[3].amount).toBeCloseTo(409_648.13, 1);
    expect(high.deductions[3].annual).toBe(calculateNetSalary({ gross: 6_000_000, date: "2026-12-10" }).incomeTax.tax);
    expect(high.netMonthly).toBeCloseTo(4_745_930.6, 1);
    expect(high.notes).toEqual([
      { kind: "maximumBase", amount: 4_967_183.95 },
      { kind: "withholding", period: "2026-12-01" },
      { kind: "exclusions" },
    ]);
  });

  it("lowers Ganancias with a dependent spouse and children", () => {
    const single = calculateSalary({ country: "AR", grossMonthly: 6_000_000, date: "2026-01-31" });
    const family = calculateSalary({ country: "AR", grossMonthly: 6_000_000, date: "2026-01-31", spouse: true, children: 2 });
    expect(single.deductions[3].amount).toBeCloseTo(624_876.85, 1);
    expect(family.deductions[3].amount).toBeCloseTo(388_586.9, 1);
    expect(family.deductions.slice(0, 3)).toEqual(single.deductions.slice(0, 3));
  });

  it("shows a month whose Ganancias gives back what earlier months withheld", () => {
    const ar = calculateSalary({ country: "AR", grossMonthly: 3_500_000 });
    const incomeTax = ar.deductions[3];
    expect(incomeTax.amount).toBeLessThan(0);
    expect(incomeTax.annual).toBeGreaterThan(0);
    expect(ar.totalDeductions).toBeLessThan(3_500_000 * 0.17);
    expect(ar.notes).toContainEqual({ kind: "refund", period: "2026-12-01" });
  });
});

describe("salary-calculator in Uruguay", () => {
  it("takes the pension, FONASA, FRL and IRPF of each month and gives no annual bonus", () => {
    const uy = calculateSalary({ country: "UY", grossMonthly: 100_000, date: "2026-12-09" });
    expect(uy.currency).toBe("UYU");
    expect(uy.deductions.map(({ key, rate, amount, annual }) => [key, rate, amount, annual])).toEqual([
      ["Aporte jubilatorio", 15, 15_000, 180_000],
      ["FONASA", 4.5, 4500, 54_000],
      ["FRL", 0.1, 100, 1200],
      ["IRPF", undefined, 5192.8, 62_313.6],
    ]);
    expect(uy.deductions[3].pct).toBeCloseTo(5.1928, 4);
    expect(uy).toMatchObject({ totalDeductions: 24_792.8, netMonthly: 75_207.2, annualGross: 1_200_000, annualNet: 902_486.4, annualNetSalary: 902_486.4 });
    expect(bonusOf(uy)).toBeNull();
    expect(uy.notes).toEqual([{ kind: "exclusions" }]);
    expect(salaryToCsv(uy, { item: "Concepto", monthly: "Mensual", annual: "Anual", pct: "%" }).trim().split(/\r?\n/).at(-1)).toMatch(/^Neto,/);
  });

  it("raises FONASA with children and a spouse and lowers IRPF with the child deduction, whole or by half", () => {
    const family = calculateSalary({ country: "UY", grossMonthly: 100_000, date: "2026-12-09", spouse: true, children: 2 });
    expect(family.deductions[1]).toMatchObject({ key: "FONASA", rate: 8, amount: 8000 });
    expect(family.deductions[3].amount).toBe(1499.6);
    expect(family.netMonthly).toBe(75_400.4);
    const half = calculateSalary({ country: "UY", grossMonthly: 100_000, date: "2026-12-09", disabledChildren: 1, uyChildShare: childShares.half });
    expect(half.deductions[1]).toMatchObject({ key: "FONASA", rate: 6, amount: 6000 });
    expect(half.deductions[3].amount).toBe(3381.2);
    expect(half.netMonthly).toBe(75_518.8);
  });

  it("takes other deductions off IRPF at the deduction rate", () => {
    const other = calculateSalary({ country: "UY", grossMonthly: 100_000, date: "2026-12-09", uyOtherDeductions: 10_000 });
    expect(other.deductions[3].amount).toBe(3792.8);
  });

  it("caps the pension contribution and says so", () => {
    const high = calculateSalary({ country: "UY", grossMonthly: 400_000, date: "2026-12-09" });
    expect(high.deductions[0].amount).toBe(43_325.4);
    expect(high.deductions[3].amount).toBe(83_115.57);
    expect(high.netMonthly).toBe(255_159.03);
    expect(high.notes).toEqual([{ kind: "pensionCap", amount: 288_836 }, { kind: "exclusions" }]);
  });
});

describe("salary-calculator in Ecuador", () => {
  it("withholds the IESS contribution and the income tax in installments from February", () => {
    const ec = calculateSalary({ country: "EC", grossMonthly: 3000, date: "2026-06-15" });
    expect(ec.currency).toBe("USD");
    expect(ec.deductions.map(({ key, rate, amount, annual }) => [key, rate, amount, annual])).toEqual([
      ["Aporte IESS", 9.45, 283.5, 3402],
      ["Impuesto a la renta", undefined, 208.79, 2296.69],
    ]);
    expect(ec.deductions[0].pct).toBe(9.45);
    expect(ec).toMatchObject({ totalDeductions: 492.29, netMonthly: 2507.71, annualGross: 36_000, annualNet: 30_301.31, annualNetSalary: 30_301.31 });
    expect(bonusOf(ec)).toBeNull();
    expect(ec.notes).toEqual([{ kind: "installments", count: 11, from: "2026-02-01", year: 2026 }, { kind: "exclusions" }]);
  });

  it("withholds no income tax in January", () => {
    const january = calculateSalary({ country: "EC", grossMonthly: 3000, date: "2026-01-20" });
    expect(january.deductions[1]).toMatchObject({ amount: 0, annual: 2296.69 });
    expect(january.netMonthly).toBe(2716.5);
  });

  it("lowers the withholding with the personal expenses up to their cap", () => {
    const expenses = calculateSalary({ country: "EC", grossMonthly: 3000, date: "2026-06-15", ecDependents: 2, ecExpenses: 5000 });
    expect(expenses.deductions[1].amount).toBe(126.97);
    expect(expenses.netMonthly).toBe(2589.53);
    expect(expenses.notes?.map((note) => note.kind)).toEqual(["installments", "exclusions"]);
    const capped = calculateSalary({ country: "EC", grossMonthly: 3000, date: "2026-06-15", ecExpenses: 6000 });
    expect(capped.deductions[1].amount).toBe(114.66);
    expect(capped.notes).toContainEqual({ kind: "expensesCap", amount: 5752.6 });
    const disability = calculateSalary({ country: "EC", grossMonthly: 3000, date: "2026-06-15", ecDisability: true, ecExpenses: 30_000 });
    expect(disability.deductions[1].amount).toBe(0);
    expect(disability.notes?.map((note) => note.kind)).toEqual(["installments", "exclusions"]);
  });
});
