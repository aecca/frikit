export type ChannelPreset = {
  id: string;
  label: string;
  commissionPct: number;
  fixedFee: number;
};

export const channelPresets: ChannelPreset[] = [
  { id: "direct", label: "Directo / Efectivo", commissionPct: 0, fixedFee: 0 },
  { id: "card", label: "Tarjeta / Stripe / Niubiz (3.9%)", commissionPct: 3.9, fixedFee: 0.3 },
  { id: "mercadolibre", label: "MercadoLibre Clásica (14%)", commissionPct: 14, fixedFee: 0 },
  { id: "delivery", label: "App Delivery / Marketplace (22%)", commissionPct: 22, fixedFee: 0 },
];

export type PricingInput = {
  unitCost: number;
  shippingAndPack: number;
  commissionPct: number; // % of gross selling price
  fixedFee: number;
  taxPct: number; // VAT/IGV included in final price
  targetMarginPct: number; // desired net profit % of net revenue (pre-tax)
};

export type PricingResult = {
  valid: boolean;
  sellingPriceWithTax: number;
  priceBeforeTax: number;
  taxAmount: number;
  commissionAmount: number;
  totalVariableCost: number;
  netProfit: number;
  netMarginPct: number;
  markupPct: number;
};

export function calculatePricing(input: PricingInput): PricingResult {
  const cost = Math.max(0, input.unitCost) + Math.max(0, input.shippingAndPack) + Math.max(0, input.fixedFee);
  const comm = Math.max(0, input.commissionPct) / 100;
  const tax = Math.max(0, input.taxPct) / 100;
  const margin = Math.max(0, input.targetMarginPct) / 100;

  // Let P = sellingPriceWithTax, netRev = P / (1 + tax)
  // netProfit = netRev - comm * P - cost = margin * netRev
  // => P * ((1 - margin) / (1 + tax) - comm) = cost
  const denom = (1 - margin) / (1 + tax) - comm;
  if (denom <= 0.001) {
    return {
      valid: false,
      sellingPriceWithTax: 0,
      priceBeforeTax: 0,
      taxAmount: 0,
      commissionAmount: 0,
      totalVariableCost: cost,
      netProfit: 0,
      netMarginPct: 0,
      markupPct: 0,
    };
  }
  const sellingPriceWithTax = cost / denom;
  const priceBeforeTax = sellingPriceWithTax / (1 + tax);
  const taxAmount = sellingPriceWithTax - priceBeforeTax;
  const commissionAmount = sellingPriceWithTax * comm;
  const netProfit = priceBeforeTax - commissionAmount - cost;
  const netMarginPct = priceBeforeTax > 0 ? (netProfit / priceBeforeTax) * 100 : 0;
  const markupPct = cost > 0 ? (netProfit / cost) * 100 : 0;

  return {
    valid: true,
    sellingPriceWithTax,
    priceBeforeTax,
    taxAmount,
    commissionAmount,
    totalVariableCost: cost + commissionAmount,
    netProfit,
    netMarginPct,
    markupPct,
  };
}

export type BreakevenResult = {
  valid: boolean;
  contributionMargin: number;
  contributionRatioPct: number;
  breakevenUnits: number;
  breakevenRevenue: number;
};

export function calculateBreakeven(fixedCosts: number, unitPrice: number, unitVariableCost: number): BreakevenResult {
  const contributionMargin = unitPrice - unitVariableCost;
  if (unitPrice <= 0 || contributionMargin <= 0) {
    return { valid: false, contributionMargin, contributionRatioPct: 0, breakevenUnits: 0, breakevenRevenue: 0 };
  }
  const breakevenUnits = Math.ceil(Math.max(0, fixedCosts) / contributionMargin);
  const breakevenRevenue = (Math.max(0, fixedCosts) / contributionMargin) * unitPrice;
  return {
    valid: true,
    contributionMargin,
    contributionRatioPct: (contributionMargin / unitPrice) * 100,
    breakevenUnits,
    breakevenRevenue,
  };
}
