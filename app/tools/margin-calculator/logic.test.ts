import { describe, expect, it } from "vitest";
import { calculateBreakeven, calculatePricing } from "./logic";

describe("margin and break-even logic", () => {
  it("computes selling price with marketplace commission and VAT to achieve exact target net margin", () => {
    const res = calculatePricing({
      unitCost: 50,
      shippingAndPack: 5,
      commissionPct: 10,
      fixedFee: 0,
      taxPct: 18,
      targetMarginPct: 25,
    });
    expect(res.valid).toBe(true);
    expect(res.netMarginPct).toBeCloseTo(25, 4);
    expect(res.sellingPriceWithTax).toBeGreaterThan(100);
    expect(res.netProfit).toBeGreaterThan(0);

    // Impossible margin + commission >= 100%
    const bad = calculatePricing({
      unitCost: 50,
      shippingAndPack: 0,
      commissionPct: 40,
      fixedFee: 0,
      taxPct: 18,
      targetMarginPct: 70,
    });
    expect(bad.valid).toBe(false);
  });

  it("calculates break-even units and revenue accurately", () => {
    const be = calculateBreakeven(10_000, 120, 70);
    expect(be.valid).toBe(true);
    expect(be.contributionMargin).toBe(50);
    expect(be.breakevenUnits).toBe(200);
    expect(be.breakevenRevenue).toBe(24_000);
  });
});
