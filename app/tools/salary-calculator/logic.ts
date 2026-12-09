import { currentValue, decimal, fraction, readData } from "~/lib/country-data";
import { writeCsv } from "~/lib/csv";
import { writeXlsx } from "~/lib/xlsx";
import brazilTax from "../../../data/br/income-tax.json";
import brazilLabor from "../../../data/br/labor.json";
import chileTax from "../../../data/cl/income-tax.json";
import chileLabor from "../../../data/cl/labor.json";
import colombiaTax from "../../../data/co/income-tax.json";
import colombiaLabor from "../../../data/co/labor.json";
import mexicoTax from "../../../data/mx/income-tax.json";
import mexicoLabor from "../../../data/mx/labor.json";
import peruTax from "../../../data/pe/income-tax.json";
import peruLabor from "../../../data/pe/labor.json";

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
  peAfpPct?: number;
  mxAguinaldoDays?: number;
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
  annualBonuses: number;
  bonusBreakdownLabel: string;
};

export const countrySalaryDefaults: Record<CountrySalaryCode, { label: string; currency: string; sampleGross: number }> = {
  PE: { label: "Perú · 5ta, AFP/ONP y CTS", currency: "PEN", sampleGross: 4500 },
  MX: { label: "México · ISR, IMSS y aguinaldo", currency: "MXN", sampleGross: 25000 },
  CO: { label: "Colombia · Salud, pensión y prima", currency: "COP", sampleGross: 5000000 },
  BR: { label: "Brasil · INSS, IRRF y 13º", currency: "BRL", sampleGross: 6500 },
  CL: { label: "Chile · AFP, Fonasa e impuesto", currency: "CLP", sampleGross: 1400000 },
};

const peru = { labor: readData("pe/labor.json", peruLabor), tax: readData("pe/income-tax.json", peruTax) };

const mexico = { labor: readData("mx/labor.json", mexicoLabor), tax: readData("mx/income-tax.json", mexicoTax) };

const colombia = { labor: readData("co/labor.json", colombiaLabor), tax: readData("co/income-tax.json", colombiaTax) };

const brazil = { labor: readData("br/labor.json", brazilLabor), tax: readData("br/income-tax.json", brazilTax) };

const chile = { labor: readData("cl/labor.json", chileLabor), tax: readData("cl/income-tax.json", chileTax) };

type Band = { upTo: number; rate: number };

function bands(rows: readonly { upTo: number | null; rate: number }[], unit = 1): Band[] {
  return rows.map((row) => ({ upTo: row.upTo === null ? Infinity : row.upTo * unit, rate: fraction(row.rate) }));
}

function progressiveTax(taxable: number, brackets: Band[]): number {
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

function share(part: number, gross: number) {
  return gross > 0 ? (part / gross) * 100 : 0;
}

export const peruAfpRate = decimal(currentValue(peru.labor.pension).afp + currentValue(peru.labor.afpInsurancePremium));

export const mexicoAguinaldoDays = currentValue(mexico.labor.yearEndBonus);

function calcPeru(gross: number, pension: "afp" | "onp", afpPct: number): SalaryResult {
  const uit = currentValue(peru.tax.uit);
  const onp = currentValue(peru.labor.pension).onp;
  const bonus = currentValue(peru.labor.gratificationBonus).essalud;
  const pensionRate = pension === "onp" ? fraction(onp) : Math.max(0, afpPct) / 100;
  const pensionDed = gross * pensionRate;
  const gratificaciones = gross * 2 * (1 + fraction(bonus));
  const annualTaxableBase = gross * 12 + gratificaciones - currentValue(peru.tax.employmentDeduction) * uit;
  const annualIr = progressiveTax(annualTaxableBase, bands(currentValue(peru.tax.employmentBrackets), uit));
  const monthlyIr = annualIr / 12;

  const totalDeductions = pensionDed + monthlyIr;
  const netMonthly = Math.max(0, gross - totalDeductions);
  const cts = gross + gross / 6;
  const annualBonuses = gratificaciones + cts;

  return {
    country: "PE",
    currency: "PEN",
    grossMonthly: gross,
    netMonthly,
    totalDeductions,
    effectiveDiscountPct: share(totalDeductions, gross),
    deductions: [
      { key: pension === "onp" ? `ONP (${onp}%)` : `AFP (${(pensionRate * 100).toFixed(2)}%)`, amount: pensionDed, pct: pensionRate * 100 },
      { key: "IR 5ta categoría", amount: monthlyIr, pct: share(monthlyIr, gross) },
    ],
    annualGross: gross * 12 + annualBonuses,
    annualNet: netMonthly * 12 + annualBonuses,
    annualBonuses,
    bonusBreakdownLabel: `Gratificaciones Jul/Dic (+${bonus}%) + CTS`,
  };
}

function calcMexico(gross: number, aguinaldoDays: number): SalaryResult {
  const row = currentValue(mexico.tax.monthlyWithholding).findLast((candidate) => gross >= candidate.lowerLimit);
  const isr = row ? row.fixedFee + (gross - row.lowerLimit) * fraction(row.rate) : 0;
  const imssRules = currentValue(mexico.labor.imss);
  const uma = currentValue(mexico.labor.uma).monthly;
  const imssBase = Math.min(gross, imssRules.capUma * uma);
  const imss = imssBase * fraction(imssRules.workerRate) + Math.max(0, imssBase - imssRules.thresholdUma * uma) * fraction(imssRules.aboveThresholdRate);
  const totalDeductions = isr + imss;
  const netMonthly = Math.max(0, gross - totalDeductions);
  const days = Math.max(mexicoAguinaldoDays, aguinaldoDays);
  const aguinaldo = (gross / 30) * days;

  return {
    country: "MX",
    currency: "MXN",
    grossMonthly: gross,
    netMonthly,
    totalDeductions,
    effectiveDiscountPct: share(totalDeductions, gross),
    deductions: [
      { key: "ISR mensual (SAT)", amount: isr, pct: share(isr, gross) },
      { key: "IMSS obrero", amount: imss, pct: share(imss, gross) },
    ],
    annualGross: gross * 12 + aguinaldo,
    annualNet: netMonthly * 12 + aguinaldo,
    annualBonuses: aguinaldo,
    bonusBreakdownLabel: `Aguinaldo (${days} días)`,
  };
}

function calcColombia(gross: number): SalaryResult {
  const minimumWage = currentValue(colombia.labor.minimumWage);
  const uvt = currentValue(colombia.tax.uvt);
  const healthPct = currentValue(colombia.labor.health);
  const pensionPct = currentValue(colombia.labor.pension);
  const fund = currentValue(colombia.labor.solidarityFund);
  const benefits = currentValue(colombia.labor.benefits);
  const salud = gross * fraction(healthPct);
  const pension = gross * fraction(pensionPct);
  const fsp = gross >= fund.fromMinimumWages * minimumWage ? gross * fraction(fund.rate) : 0;
  const depuratedUvt = ((gross - salud - pension - fsp) * (1 - fraction(currentValue(colombia.tax.exemptLaborIncome)))) / uvt;
  const row = currentValue(colombia.tax.monthlyWithholding).findLast((candidate) => depuratedUvt > candidate.overUvt);
  const reteUvt = row ? (depuratedUvt - row.overUvt) * fraction(row.rate) + row.plusUvt : 0;
  const retefuente = reteUvt * uvt;
  const totalDeductions = salud + pension + fsp + retefuente;
  const netMonthly = Math.max(0, gross - totalDeductions);
  const annualBonuses = gross * decimal(benefits.servicePremiumMonths + benefits.severanceMonths * (1 + fraction(benefits.severanceInterest)));

  return {
    country: "CO",
    currency: "COP",
    grossMonthly: gross,
    netMonthly,
    totalDeductions,
    effectiveDiscountPct: share(totalDeductions, gross),
    deductions: [
      { key: `Salud (${healthPct}%)`, amount: salud, pct: healthPct },
      { key: `Pensión (${pensionPct}%)`, amount: pension, pct: pensionPct },
      ...(fsp > 0 ? [{ key: `Fondo Solidaridad (${fund.rate}%)`, amount: fsp, pct: fund.rate }] : []),
      { key: "Retefuente (est.)", amount: retefuente, pct: share(retefuente, gross) },
    ],
    annualGross: gross * 12 + annualBonuses,
    annualNet: netMonthly * 12 + annualBonuses,
    annualBonuses,
    bonusBreakdownLabel: `Prima (Jun/Dic) + Cesantías (+${benefits.severanceInterest}%)`,
  };
}

function cents(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function brazilTaxReduction(gross: number) {
  const rule = currentValue(brazil.tax.reduction);
  if (gross <= rule.fullUpTo) return rule.fullMax;
  if (gross <= rule.partialUpTo) return Math.max(0, rule.partialAmount - rule.partialRate * gross);
  return 0;
}

function brazilIncomeTax(base: number, gross: number) {
  const table = currentValue(brazil.tax.monthlyWithholding);
  const row = table.find((candidate) => candidate.upTo === null || base <= candidate.upTo) ?? table[table.length - 1];
  const tableTax = cents(Math.max(0, base * fraction(row.rate) - row.deduction));
  return cents(tableTax - Math.min(tableTax, brazilTaxReduction(gross)));
}

function calcBrazil(gross: number): SalaryResult {
  const inssRows = currentValue(brazil.labor.inss);
  const inssCeiling = inssRows[inssRows.length - 1].upTo ?? Infinity;
  const inss = progressiveTax(Math.min(gross, inssCeiling), bands(inssRows));
  const irBase = Math.max(0, gross - Math.max(inss, currentValue(brazil.tax.simplifiedDiscount)));
  const irrf = brazilIncomeTax(irBase, gross);
  const totalDeductions = inss + irrf;
  const netMonthly = Math.max(0, gross - totalDeductions);
  const [bonusParts, bonusOf] = currentValue(brazil.labor.vacations).bonus;
  const vacationBonus = (gross * bonusParts) / bonusOf;
  const annualBonuses = netMonthly + vacationBonus;

  return {
    country: "BR",
    currency: "BRL",
    grossMonthly: gross,
    netMonthly,
    totalDeductions,
    effectiveDiscountPct: share(totalDeductions, gross),
    deductions: [
      { key: "INSS progressivo", amount: inss, pct: share(inss, gross) },
      { key: "IRRF", amount: irrf, pct: share(irrf, gross) },
    ],
    annualGross: gross * 13 + vacationBonus,
    annualNet: netMonthly * 12 + annualBonuses,
    annualBonuses,
    bonusBreakdownLabel: `13º salário + ${bonusParts}/${bonusOf} de férias`,
  };
}

function calcChile(gross: number): SalaryResult {
  const utm = currentValue(chile.tax.utm);
  const pensionRule = currentValue(chile.labor.pension);
  const afpPct = decimal(pensionRule.afp + pensionRule.commission);
  const healthPct = currentValue(chile.labor.health);
  const unemploymentPct = currentValue(chile.labor.unemploymentInsurance);
  const gratification = currentValue(chile.labor.gratification);
  const afp = gross * fraction(afpPct);
  const salud = gross * fraction(healthPct);
  const cesantia = gross * fraction(unemploymentPct);
  const taxableUtm = Math.max(0, gross - afp - salud - cesantia) / utm;
  const impuesto = progressiveTax(taxableUtm, bands(currentValue(chile.tax.monthlyBrackets))) * utm;
  const totalDeductions = afp + salud + cesantia + impuesto;
  const netMonthly = Math.max(0, gross - totalDeductions);
  const gratificacionLegal = Math.min(gross * fraction(gratification.share), (gratification.maxMinimumWages * currentValue(chile.labor.minimumWage)) / 12) * 12;

  return {
    country: "CL",
    currency: "CLP",
    grossMonthly: gross,
    netMonthly,
    totalDeductions,
    effectiveDiscountPct: share(totalDeductions, gross),
    deductions: [
      { key: `AFP (${afpPct}%)`, amount: afp, pct: afpPct },
      { key: `Salud Fonasa (${healthPct}%)`, amount: salud, pct: healthPct },
      { key: `Seguro Cesantía (${unemploymentPct}%)`, amount: cesantia, pct: unemploymentPct },
      { key: "Impuesto Único", amount: impuesto, pct: share(impuesto, gross) },
    ],
    annualGross: gross * 12 + gratificacionLegal,
    annualNet: netMonthly * 12 + gratificacionLegal,
    annualBonuses: gratificacionLegal,
    bonusBreakdownLabel: "Gratificación legal anual (est.)",
  };
}

export function calculateSalary(input: SalaryInput): SalaryResult {
  const gross = Math.max(0, Number.isFinite(input.grossMonthly) ? input.grossMonthly : 0);
  if (input.country === "PE") return calcPeru(gross, input.pePension ?? "afp", input.peAfpPct ?? peruAfpRate);
  if (input.country === "MX") return calcMexico(gross, input.mxAguinaldoDays ?? mexicoAguinaldoDays);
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
