import { describe, expect, it } from "vitest";
import { calculateCompound, calculateIrr, evaluateCashFlows, parseCashFlows } from "./logic";

describe("compound-interest and NPV/IRR logic", () => {
  it("compounds initial principal + monthly contributions and adjusts for inflation", () => {
    const res = calculateCompound({
      initial: 10_000,
      monthlyContribution: 500,
      annualRatePct: 10,
      years: 10,
      inflationPct: 3,
      compoundsPerYear: 12,
    });
    expect(res.totalContributed).toBe(70_000);
    expect(res.finalBalance).toBeGreaterThan(125_000);
    expect(res.totalInterest).toBeCloseTo(res.finalBalance - 70_000, 1);
    expect(res.realFinalBalance).toBeLessThan(res.finalBalance);
    expect(res.rows).toHaveLength(10);
  });

  it("calculates NPV, IRR, and fractional payback period accurately", () => {
    const flows = parseCashFlows("-10000, 3500, 4000, 4500, 3000");
    expect(flows).toEqual([-10000, 3500, 4000, 4500, 3000]);
    const evalRes = evaluateCashFlows(flows, 10);
    expect(evalRes.npv).toBeGreaterThan(1800);
    expect(evalRes.irr).not.toBeNull();
    expect(evalRes.irr! * 100).toBeCloseTo(18.62, 1);
    expect(evalRes.paybackPeriod).toBeCloseTo(2.56, 1);

    expect(calculateIrr([100, 200, 300])).toBeNull();
  });
});
