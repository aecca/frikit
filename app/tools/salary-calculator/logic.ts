import { writeCsv } from "~/lib/csv";
import { writeXlsx } from "~/lib/xlsx";

export type CountrySalaryCode = "PE" | "MX" | "CO" | "BR" | "CL";

export type SalaryDeductionItem = {
  key: string;
  amount: number;
  pct: number;
};

export type SalaryInput = {
  country: CountrySalaryCode;
  grossMonthly: number;
  pePension?: "afp" | "onp";
  peAfpPct?: number; // default 11.74% (10% aporte + 1.74% seguro, comisión saldo)
  mxAguinaldoDays?: number; // default 15
};

export type SalaryResult = {
  country: CountrySalaryCode;
  currency: string;
  grossMonthly: number;
  netMonthly: number;
  totalDeductions: number;
  effectiveDiscountPct: number;
  deductions: SalaryDeductionItem[];
  annualGross: number;
  annualNet: number;
  annualBonuses: number; // gratificación + CTS / aguinaldo / prima / 13º
  bonusBreakdownLabel: string;
};

export const countrySalaryDefaults: Record<CountrySalaryCode, { label: string; currency: string; sampleGross: number }> = {
  PE: { label: "🇵🇪 Perú (5ta · AFP/ONP · CTS)", currency: "PEN", sampleGross: 4500 },
  MX: { label: "🇲🇽 México (ISR · IMSS · Aguinaldo)", currency: "MXN", sampleGross: 25000 },
  CO: { label: "🇨🇴 Colombia (Salud · Pensión · Prima)", currency: "COP", sampleGross: 5000000 },
  BR: { label: "🇧🇷 Brasil (INSS · IRRF · 13º)", currency: "BRL", sampleGross: 6500 },
  CL: { label: "🇨🇱 Chile (AFP · Fonasa · Impuesto)", currency: "CLP", sampleGross: 1400000 },
};

function progressiveTax(taxable: number, brackets: Array<{ upTo: number; rate: number }>): number {
  if (taxable <= 0) return 0;
  let remaining = taxable;
  let prev = 0;
  let tax = 0;
  for (const b of brackets) {
    const span = Math.min(remaining, b.upTo - prev);
    if (span <= 0) break;
    tax += span * b.rate;
    remaining -= span;
    prev = b.upTo;
  }
  return tax;
}

function calcPeru(gross: number, pension: "afp" | "onp", afpPct: number): SalaryResult {
  const UIT = 5350; // Reference UIT 2025/2026
  const pensionRate = pension === "onp" ? 0.13 : Math.max(0, afpPct) / 100;
  const pensionDed = gross * pensionRate;

  // Annual 5th category income: 12 salaries + 2 gratificaciones (Jul & Dec)
  const annualTaxableBase = gross * 14 - 7 * UIT;
  const annualIr = progressiveTax(annualTaxableBase, [
    { upTo: 5 * UIT, rate: 0.08 },
    { upTo: 20 * UIT, rate: 0.14 },
    { upTo: 35 * UIT, rate: 0.17 },
    { upTo: 45 * UIT, rate: 0.2 },
    { upTo: Infinity, rate: 0.3 },
  ]);
  const monthlyIr = annualIr / 12;

  const totalDeductions = pensionDed + monthlyIr;
  const netMonthly = Math.max(0, gross - totalDeductions);
  // 2 gratificaciones + 9% EsSalud bonus + CTS (~1.167 salaries/year)
  const gratificaciones = gross * 2 * 1.09;
  const cts = (gross + gross / 6);
  const annualBonuses = gratificaciones + cts;

  return {
    country: "PE",
    currency: "PEN",
    grossMonthly: gross,
    netMonthly,
    totalDeductions,
    effectiveDiscountPct: gross > 0 ? (totalDeductions / gross) * 100 : 0,
    deductions: [
      { key: pension === "onp" ? "ONP (13%)" : `AFP (${(pensionRate * 100).toFixed(2)}%)`, amount: pensionDed, pct: pensionRate * 100 },
      { key: "IR 5ta categoría", amount: monthlyIr, pct: gross > 0 ? (monthlyIr / gross) * 100 : 0 },
    ],
    annualGross: gross * 12 + annualBonuses,
    annualNet: netMonthly * 12 + annualBonuses,
    annualBonuses,
    bonusBreakdownLabel: "Gratificaciones Jul/Dic (+9%) + CTS",
  };
}

function calcMexico(gross: number, aguinaldoDays: number): SalaryResult {
  // SAT Monthly ISR progressive brackets (MXN)
  const isrBrackets = [
    { lo: 0.01, fixed: 0, rate: 0.0192 },
    { lo: 746.05, fixed: 14.32, rate: 0.064 },
    { lo: 6332.06, fixed: 371.83, rate: 0.1088 },
    { lo: 11128.02, fixed: 893.63, rate: 0.16 },
    { lo: 12935.83, fixed: 1182.88, rate: 0.1792 },
    { lo: 15487.72, fixed: 1640.18, rate: 0.2136 },
    { lo: 31236.5, fixed: 5004.12, rate: 0.2352 },
    { lo: 49233.01, fixed: 9236.89, rate: 0.3 },
    { lo: 93993.91, fixed: 22665.17, rate: 0.32 },
    { lo: 125325.21, fixed: 32691.18, rate: 0.34 },
    { lo: 375975.62, fixed: 117912.32, rate: 0.35 },
  ];
  let isr = 0;
  for (let i = isrBrackets.length - 1; i >= 0; i -= 1) {
    if (gross >= isrBrackets[i].lo) {
      isr = isrBrackets[i].fixed + (gross - isrBrackets[i].lo) * isrBrackets[i].rate;
      break;
    }
  }
  // Employee IMSS estimate (capped at 25 UMA monthly ~86,000 MXN)
  const imssBase = Math.min(gross, 86_000);
  const imss = imssBase * 0.025;
  const totalDeductions = isr + imss;
  const netMonthly = Math.max(0, gross - totalDeductions);
  const aguinaldo = (gross / 30) * Math.max(15, aguinaldoDays);

  return {
    country: "MX",
    currency: "MXN",
    grossMonthly: gross,
    netMonthly,
    totalDeductions,
    effectiveDiscountPct: gross > 0 ? (totalDeductions / gross) * 100 : 0,
    deductions: [
      { key: "ISR mensual (SAT)", amount: isr, pct: gross > 0 ? (isr / gross) * 100 : 0 },
      { key: "IMSS obrero", amount: imss, pct: gross > 0 ? (imss / gross) * 100 : 0 },
    ],
    annualGross: gross * 12 + aguinaldo,
    annualNet: netMonthly * 12 + aguinaldo,
    annualBonuses: aguinaldo,
    bonusBreakdownLabel: `Aguinaldo (${Math.max(15, aguinaldoDays)} días)`,
  };
}

function calcColombia(gross: number): SalaryResult {
  const SMMLV = 1_423_500;
  const UVT = 49_799;
  const salud = gross * 0.04;
  const pension = gross * 0.04;
  const fsp = gross >= 4 * SMMLV ? gross * 0.01 : 0;
  // Simplified Retefuente on depurated base (75% after mandatory contributions)
  const depuratedUvt = ((gross - salud - pension - fsp) * 0.75) / UVT;
  const reteUvt =
    depuratedUvt <= 95
      ? 0
      : depuratedUvt <= 150
        ? (depuratedUvt - 95) * 0.19
        : depuratedUvt <= 360
          ? (depuratedUvt - 150) * 0.28 + 10.45
          : (depuratedUvt - 360) * 0.33 + 69.25;
  const retefuente = reteUvt * UVT;
  const totalDeductions = salud + pension + fsp + retefuente;
  const netMonthly = Math.max(0, gross - totalDeductions);
  // Prima (1 salary/yr) + Cesantías (1 salary/yr) + Intereses cesantías (12%)
  const annualBonuses = gross * 2.12;

  return {
    country: "CO",
    currency: "COP",
    grossMonthly: gross,
    netMonthly,
    totalDeductions,
    effectiveDiscountPct: gross > 0 ? (totalDeductions / gross) * 100 : 0,
    deductions: [
      { key: "Salud (4%)", amount: salud, pct: 4 },
      { key: "Pensión (4%)", amount: pension, pct: 4 },
      ...(fsp > 0 ? [{ key: "Fondo Solidaridad (1%)", amount: fsp, pct: 1 }] : []),
      { key: "Retefuente (est.)", amount: retefuente, pct: gross > 0 ? (retefuente / gross) * 100 : 0 },
    ],
    annualGross: gross * 12 + annualBonuses,
    annualNet: netMonthly * 12 + annualBonuses,
    annualBonuses,
    bonusBreakdownLabel: "Prima (Jun/Dic) + Cesantías (+12%)",
  };
}

function calcBrazil(gross: number): SalaryResult {
  // Progressive INSS (capped at R$ 8,157.41)
  const inssBase = Math.min(gross, 8157.41);
  const inss = progressiveTax(inssBase, [
    { upTo: 1518, rate: 0.075 },
    { upTo: 2793.88, rate: 0.09 },
    { upTo: 4190.83, rate: 0.12 },
    { upTo: 8157.41, rate: 0.14 },
  ]);
  const irBase = Math.max(0, gross - inss);
  const irrf = progressiveTax(irBase, [
    { upTo: 2259.2, rate: 0 },
    { upTo: 2826.65, rate: 0.075 },
    { upTo: 3751.05, rate: 0.15 },
    { upTo: 4664.68, rate: 0.225 },
    { upTo: Infinity, rate: 0.275 },
  ]);
  const totalDeductions = inss + irrf;
  const netMonthly = Math.max(0, gross - totalDeductions);
  // 13º salário (net) + 1/3 férias
  const annualBonuses = netMonthly + gross / 3;

  return {
    country: "BR",
    currency: "BRL",
    grossMonthly: gross,
    netMonthly,
    totalDeductions,
    effectiveDiscountPct: gross > 0 ? (totalDeductions / gross) * 100 : 0,
    deductions: [
      { key: "INSS progressivo", amount: inss, pct: gross > 0 ? (inss / gross) * 100 : 0 },
      { key: "IRRF", amount: irrf, pct: gross > 0 ? (irrf / gross) * 100 : 0 },
    ],
    annualGross: gross * 13 + gross / 3,
    annualNet: netMonthly * 12 + annualBonuses,
    annualBonuses,
    bonusBreakdownLabel: "13º salário + 1/3 de férias",
  };
}

function calcChile(gross: number): SalaryResult {
  const UTM = 67_500;
  const afp = gross * 0.1144;
  const salud = gross * 0.07;
  const cesantia = gross * 0.006;
  const taxableUtm = Math.max(0, gross - afp - salud - cesantia) / UTM;
  const impUtm = progressiveTax(taxableUtm, [
    { upTo: 13.5, rate: 0 },
    { upTo: 30, rate: 0.04 },
    { upTo: 50, rate: 0.08 },
    { upTo: 70, rate: 0.135 },
    { upTo: 90, rate: 0.23 },
    { upTo: 120, rate: 0.304 },
    { upTo: Infinity, rate: 0.35 },
  ]);
  const impuesto = impUtm * UTM;
  const totalDeductions = afp + salud + cesantia + impuesto;
  const netMonthly = Math.max(0, gross - totalDeductions);
  const gratificacionLegal = Math.min(gross * 0.25, (4.75 * 500_000) / 12) * 12;

  return {
    country: "CL",
    currency: "CLP",
    grossMonthly: gross,
    netMonthly,
    totalDeductions,
    effectiveDiscountPct: gross > 0 ? (totalDeductions / gross) * 100 : 0,
    deductions: [
      { key: "AFP (11.44%)", amount: afp, pct: 11.44 },
      { key: "Salud Fonasa (7%)", amount: salud, pct: 7 },
      { key: "Seguro Cesantía (0.6%)", amount: cesantia, pct: 0.6 },
      { key: "Impuesto Único", amount: impuesto, pct: gross > 0 ? (impuesto / gross) * 100 : 0 },
    ],
    annualGross: gross * 12 + gratificacionLegal,
    annualNet: netMonthly * 12 + gratificacionLegal,
    annualBonuses: gratificacionLegal,
    bonusBreakdownLabel: "Gratificación legal anual (est.)",
  };
}

export function calculateSalary(input: SalaryInput): SalaryResult {
  const gross = Math.max(0, Number.isFinite(input.grossMonthly) ? input.grossMonthly : 0);
  if (input.country === "PE") return calcPeru(gross, input.pePension ?? "afp", input.peAfpPct ?? 11.74);
  if (input.country === "MX") return calcMexico(gross, input.mxAguinaldoDays ?? 15);
  if (input.country === "CO") return calcColombia(gross);
  if (input.country === "BR") return calcBrazil(gross);
  return calcChile(gross);
}

export function salaryToCsv(res: SalaryResult, headers: { item: string; monthly: string; annual: string; pct: string }): string {
  const rows = [
    [headers.item, headers.monthly, headers.annual, headers.pct],
    ["Bruto", res.grossMonthly.toFixed(2), (res.grossMonthly * 12).toFixed(2), "100.0%"],
    ...res.deductions.map((d) => [d.key, (-d.amount).toFixed(2), (-d.amount * 12).toFixed(2), `${d.pct.toFixed(2)}%`]),
    ["Neto", res.netMonthly.toFixed(2), (res.netMonthly * 12).toFixed(2), `${(100 - res.effectiveDiscountPct).toFixed(2)}%`],
    [res.bonusBreakdownLabel, "", res.annualBonuses.toFixed(2), ""],
  ];
  return writeCsv(rows);
}

export function salaryToXlsx(res: SalaryResult, headers: { item: string; monthly: string; annual: string; pct: string }): Uint8Array {
  return writeXlsx([
    {
      name: `Sueldo-${res.country}`,
      columns: [
        { header: headers.item, kind: "text", width: 28 },
        { header: headers.monthly, kind: "money", width: 16 },
        { header: headers.annual, kind: "money", width: 16 },
        { header: headers.pct, kind: "text", width: 12 },
      ],
      rows: [
        ["Bruto", Number(res.grossMonthly.toFixed(2)), Number((res.grossMonthly * 12).toFixed(2)), "100%"],
        ...res.deductions.map((d) => [d.key, Number((-d.amount).toFixed(2)), Number((-d.amount * 12).toFixed(2)), `${d.pct.toFixed(2)}%`]),
        ["Neto", Number(res.netMonthly.toFixed(2)), Number((res.netMonthly * 12).toFixed(2)), `${(100 - res.effectiveDiscountPct).toFixed(2)}%`],
        [res.bonusBreakdownLabel, 0, Number(res.annualBonuses.toFixed(2)), ""],
      ],
    },
  ]);
}
