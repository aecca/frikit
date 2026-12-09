import { describe, expect, it, vi } from "vitest";
import { calculateSalary } from "./logic";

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
});
