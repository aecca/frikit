export type SaleCosts = {
  unitCost: number;
  shippingAndPack: number;
  commissionPct: number;
  fixedFee: number;
  taxPct: number;
};

export type Sale = {
  priceWithTax: number;
  priceBeforeTax: number;
  tax: number;
  commission: number;
  fixedFee: number;
  fees: number;
  productCost: number;
  profit: number;
  marginPct: number | null;
  markupPct: number | null;
};

const positive = (value: number) => (Number.isFinite(value) ? Math.max(0, value) : 0);

export function saleAt(costs: SaleCosts, priceWithTax: number): Sale {
  const price = positive(priceWithTax);
  const priceBeforeTax = price / (1 + positive(costs.taxPct) / 100);
  const commission = (price * positive(costs.commissionPct)) / 100;
  const fixedFee = positive(costs.fixedFee);
  const productCost = positive(costs.unitCost) + positive(costs.shippingAndPack);
  const profit = priceBeforeTax - commission - fixedFee - productCost;
  return {
    priceWithTax: price,
    priceBeforeTax,
    tax: price - priceBeforeTax,
    commission,
    fixedFee,
    fees: commission + fixedFee,
    productCost,
    profit,
    marginPct: priceBeforeTax > 0 ? (profit / priceBeforeTax) * 100 : null,
    markupPct: productCost > 0 ? (profit / productCost) * 100 : null,
  };
}

export function priceForMargin(costs: SaleCosts, targetMarginPct: number): Sale | null {
  const margin = (Number.isFinite(targetMarginPct) ? targetMarginPct : 0) / 100;
  const share = (1 - margin) / (1 + positive(costs.taxPct) / 100) - positive(costs.commissionPct) / 100;
  if (margin >= 1 || share <= 1e-9) return null;
  const fixed = positive(costs.unitCost) + positive(costs.shippingAndPack) + positive(costs.fixedFee);
  return saleAt(costs, fixed / share);
}

export type Breakeven = {
  contribution: number;
  contributionPct: number;
  exactUnits: number;
  units: number;
  revenue: number;
};

export function breakeven(fixedCosts: number, unitPrice: number, unitVariableCost: number): Breakeven | null {
  const contribution = unitPrice - positive(unitVariableCost);
  if (!(unitPrice > 0) || !(contribution > 0)) return null;
  const exactUnits = positive(fixedCosts) / contribution;
  return {
    contribution,
    contributionPct: (contribution / unitPrice) * 100,
    exactUnits,
    units: Math.max(0, Math.ceil(exactUnits - 1e-9)),
    revenue: exactUnits * unitPrice,
  };
}
