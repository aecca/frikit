import { describe, expect, it } from "vitest";
import { breakeven, priceForMargin, saleAt } from "./logic";

const costs = { unitCost: 45, shippingAndPack: 5, commissionPct: 3.9, fixedFee: 0.3, taxPct: 18 };

describe("price for a target margin, checked with exact fractions", () => {
  it("leaves the target margin on the price before tax", () => {
    const sale = priceForMargin(costs, 30)!;
    expect(sale.priceWithTax).toBeCloseTo(90.75812715985198, 10);
    expect(sale.priceBeforeTax).toBeCloseTo(76.91366708462033, 10);
    expect(sale.tax).toBeCloseTo(13.844460075231659, 10);
    expect(sale.commission).toBeCloseTo(3.5395669592342274, 10);
    expect(sale.fees).toBeCloseTo(3.8395669592342274, 10);
    expect(sale.productCost).toBe(50);
    expect(sale.profit).toBeCloseTo(23.074100125386096, 10);
    expect(sale.marginPct).toBeCloseTo(30, 10);
    expect(sale.markupPct).toBeCloseTo(46.14820025077219, 10);
  });

  it("matches a 14 % commission without a fixed fee", () => {
    const sale = priceForMargin({ ...costs, commissionPct: 14, fixedFee: 0 }, 30)!;
    expect(sale.priceWithTax).toBeCloseTo(110.32161555721765, 10);
    expect(sale.profit).toBeCloseTo(28.047868362004486, 10);
  });

  it("says when no price reaches the margin", () => {
    expect(priceForMargin({ ...costs, commissionPct: 40 }, 70)).toBeNull();
    expect(priceForMargin(costs, 100)).toBeNull();
  });
});

describe("margin of a given price", () => {
  it("gives margin on the price and on the cost from the same profit", () => {
    const plain = saleAt({ unitCost: 50, shippingAndPack: 0, commissionPct: 0, fixedFee: 0, taxPct: 0 }, 90);
    expect(plain.profit).toBe(40);
    expect(plain.marginPct).toBeCloseTo(44.44444444444444, 12);
    expect(plain.markupPct).toBeCloseTo(80, 12);
    const taxed = saleAt({ unitCost: 50, shippingAndPack: 0, commissionPct: 0, fixedFee: 0, taxPct: 18 }, 118);
    expect(taxed.priceBeforeTax).toBeCloseTo(100, 12);
    expect(taxed.marginPct).toBeCloseTo(50, 12);
    expect(taxed.markupPct).toBeCloseTo(100, 12);
  });

  it("rounds trip with the suggested price and shows losses", () => {
    expect(saleAt(costs, 90.76).marginPct).toBeCloseTo(30.001349493168796, 10);
    const loss = saleAt(costs, 40);
    expect(loss.profit).toBeCloseTo(-17.96169491525424, 10);
    expect(loss.marginPct).toBeCloseTo(-52.987, 10);
    expect(loss.markupPct).toBeCloseTo(-35.92338983050848, 10);
    expect(saleAt({ ...costs, unitCost: 0, shippingAndPack: 0 }, 0)).toMatchObject({ marginPct: null, markupPct: null });
  });
});

describe("break-even", () => {
  it("gives exact and whole units", () => {
    const point = breakeven(12_000, 120, 65)!;
    expect(point.contribution).toBe(55);
    expect(point.contributionPct).toBeCloseTo(45.833333333333336, 12);
    expect(point.exactUnits).toBeCloseTo(218.1818181818182, 12);
    expect(point.units).toBe(219);
    expect(point.revenue).toBeCloseTo(26_181.81818181818, 8);
    expect(breakeven(10_000, 120, 70)).toMatchObject({ units: 200, revenue: 24_000 });
    expect(breakeven(0, 120, 70)).toMatchObject({ units: 0, revenue: 0 });
  });

  it("has no break-even when each sale doesn't cover its own cost", () => {
    expect(breakeven(12_000, 60, 65)).toBeNull();
    expect(breakeven(12_000, 0, 0)).toBeNull();
  });
});
