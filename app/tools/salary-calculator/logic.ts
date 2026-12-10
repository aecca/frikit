import { calculateNetSalary, type NetSalary, type SalaryConcept } from "~/lib/argentina-labor";
import { inssOn, irrfOn, vacationRules } from "~/lib/brazil-labor";
import { currentValue, decimal, fraction, readData, today } from "~/lib/country-data";
import { writeCsv } from "~/lib/csv";
import { type Concept as EcuadorConcept, netSalary as ecuadorNetSalary } from "~/lib/ecuador-labor";
import { type Household, noDependents, payroll } from "~/lib/uruguay-payroll";
import { writeXlsx } from "~/lib/xlsx";
import chileTax from "../../../data/cl/income-tax.json";
import chileLabor from "../../../data/cl/labor.json";
import colombiaTax from "../../../data/co/income-tax.json";
import colombiaLabor from "../../../data/co/labor.json";
import mexicoTax from "../../../data/mx/income-tax.json";
import mexicoLabor from "../../../data/mx/labor.json";
import peruTax from "../../../data/pe/income-tax.json";
import peruLabor from "../../../data/pe/labor.json";

export const countries = ["PE", "MX", "CO", "AR", "CL", "EC", "BR", "UY"] as const;

export type CountrySalaryCode = (typeof countries)[number];

export type SalaryDeductionItem = {
  key: string;
  rate?: number;
  amount: number;
  pct: number;
  annual?: number;
};

export type Family = { spouse: boolean; children: number; disabledChildren: number };

export type EcuadorLoads = { dependents: number; expenses: number; disability: boolean };

export type SalaryInput = Partial<Family> & {
  country: CountrySalaryCode;
  grossMonthly: number;
  date?: string;
  pePension?: "afp" | "onp";
  peAfpPct?: number;
  mxAguinaldoDays?: number;
  uyChildShare?: number;
  uyOtherDeductions?: number;
  ecDependents?: number;
  ecExpenses?: number;
  ecDisability?: boolean;
};

export const noteKinds = ["minimumBase", "maximumBase", "pensionCap", "expensesCap", "withholding", "refund", "installments", "exclusions"] as const;

export type SalaryNote =
  | { kind: "minimumBase" | "maximumBase" | "pensionCap" | "expensesCap"; amount: number }
  | { kind: "withholding" | "refund"; period: string }
  | { kind: "installments"; count: number; from: string; year: number }
  | { kind: "exclusions" };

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
  annualBonuses?: number;
  bonusBreakdownLabel?: string;
  annualNetSalary?: number;
  notes?: SalaryNote[];
};

export const countrySalaryDefaults: Record<CountrySalaryCode, { currency: string; sampleGross: number }> = {
  PE: { currency: "PEN", sampleGross: 4500 },
  MX: { currency: "MXN", sampleGross: 25000 },
  CO: { currency: "COP", sampleGross: 5000000 },
  AR: { currency: "ARS", sampleGross: 4000000 },
  CL: { currency: "CLP", sampleGross: 1400000 },
  EC: { currency: "USD", sampleGross: 1500 },
  BR: { currency: "BRL", sampleGross: 6500 },
  UY: { currency: "UYU", sampleGross: 70000 },
};

export const noFamily: Family = { spouse: false, children: 0, disabledChildren: 0 };

export const childShares = { full: noDependents.childShare, half: noDependents.childShare / 2 };

export const noOtherDeductions = noDependents.otherDeductions;

export const noLoads: EcuadorLoads = { dependents: 0, expenses: 0, disability: false };

const peru = { labor: readData("pe/labor.json", peruLabor), tax: readData("pe/income-tax.json", peruTax) };

const mexico = { labor: readData("mx/labor.json", mexicoLabor), tax: readData("mx/income-tax.json", mexicoTax) };

const colombia = { labor: readData("co/labor.json", colombiaLabor), tax: readData("co/income-tax.json", colombiaTax) };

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
      { ...concept(pension === "onp" ? "ONP" : "AFP", pension === "onp" ? onp : cents(pensionRate * 100)), amount: pensionDed, pct: pensionRate * 100 },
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
      { ...concept("Salud", healthPct), amount: salud, pct: healthPct },
      { ...concept("Pensión", pensionPct), amount: pension, pct: pensionPct },
      ...(fsp > 0 ? [{ ...concept("Fondo Solidaridad", fund.rate), amount: fsp, pct: fund.rate }] : []),
      { key: "Retefuente (est.)", amount: retefuente, pct: share(retefuente, gross) },
    ],
    annualGross: gross * 12 + annualBonuses,
    annualNet: netMonthly * 12 + annualBonuses,
    annualBonuses,
    bonusBreakdownLabel: `Prima (Jun/Dic) + Cesantías (+${benefits.severanceInterest}%)`,
  };
}

function calcBrazil(gross: number): SalaryResult {
  const inss = inssOn(gross);
  const irrf = irrfOn(gross, inss);
  const totalDeductions = inss + irrf;
  const netMonthly = Math.max(0, gross - totalDeductions);
  const [bonusParts, bonusOf] = vacationRules.bonus;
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
      { ...concept("AFP", afpPct), amount: afp, pct: afpPct },
      { ...concept("Salud Fonasa", healthPct), amount: salud, pct: healthPct },
      { ...concept("Seguro Cesantía", unemploymentPct), amount: cesantia, pct: unemploymentPct },
      { key: "Impuesto Único", amount: impuesto, pct: share(impuesto, gross) },
    ],
    annualGross: gross * 12 + gratificacionLegal,
    annualNet: netMonthly * 12 + gratificacionLegal,
    annualBonuses: gratificacionLegal,
    bonusBreakdownLabel: "Gratificación legal anual (est.)",
  };
}

function cents(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

const argentinaNames: Record<SalaryConcept, string> = { pension: "Jubilación", pami: "PAMI", health: "Obra social", incomeTax: "Ganancias" };

function concept(key: string, rate?: number) {
  return rate === undefined ? { key } : { key, rate };
}

function plainLabel(item: SalaryDeductionItem) {
  return item.rate === undefined ? item.key : `${item.key} (${item.rate}%)`;
}

function sumOf(values: readonly number[]) {
  return cents(values.reduce((total, value) => total + value, 0));
}

function monthsOf(date: string) {
  const year = date.slice(0, 4);
  return Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, "0")}-01`);
}

function argentinaNotes(month: NetSalary, paid: boolean): SalaryNote[] {
  const base = month.contributionBase;
  return [
    ...(paid && base.raised ? [{ kind: "minimumBase" as const, amount: base.minimum }] : []),
    ...(base.capped ? [{ kind: "maximumBase" as const, amount: base.maximum }] : []),
    { kind: month.incomeTax.amount < 0 ? "refund" : "withholding", period: month.period },
    { kind: "exclusions" },
  ];
}

function calcArgentina(gross: number, family: Family, date: string): SalaryResult {
  const paid = gross > 0;
  const withheld = (amount: number) => (paid ? amount : 0);
  const current = calculateNetSalary({ gross, date, ...family });
  const year = monthsOf(date).map((month) => calculateNetSalary({ gross, date: month, ...family }));
  const withSac = year[year.length - 1].incomeTax;
  const deductions = current.deductions.map((item, index) => {
    const amount = withheld(item.amount);
    return { ...concept(argentinaNames[item.concept], item.rate), amount, pct: share(amount, gross), annual: withheld(sumOf(year.map((month) => month.deductions[index].amount))) };
  });
  const totalDeductions = withheld(current.totalDeductions);
  const annualNetSalary = Math.max(0, withheld(sumOf(year.map((month) => month.net))));
  const annualNet = Math.max(0, withheld(cents(withSac.gross - withSac.contributions - withSac.tax)));

  return {
    country: "AR",
    currency: "ARS",
    grossMonthly: gross,
    netMonthly: Math.max(0, cents(gross - totalDeductions)),
    totalDeductions,
    effectiveDiscountPct: share(totalDeductions, gross),
    deductions,
    annualGross: withSac.gross,
    annualNet,
    annualBonuses: cents(annualNet - annualNetSalary),
    bonusBreakdownLabel: "Aguinaldo (SAC) neto de aportes",
    annualNetSalary,
    notes: argentinaNotes(current, paid),
  };
}

function yearlyItems<Month>(gross: number, current: Month, year: readonly Month[], rows: readonly { key: string; rate?: number; amount: (month: Month) => number }[]) {
  return rows.map(({ amount, ...name }) => ({ ...name, amount: amount(current), pct: share(amount(current), gross), annual: sumOf(year.map(amount)) }));
}

function calcUruguay(gross: number, household: Household, date: string): SalaryResult {
  const current = payroll({ ...household, gross, date });
  const year = monthsOf(date).map((month) => payroll({ ...household, gross, date: month }));
  const deductions = yearlyItems(gross, current, year, [
    { key: "Aporte jubilatorio", rate: current.pension.rate, amount: (month) => month.pension.amount },
    { key: "FONASA", rate: current.fonasa.rate, amount: (month) => month.fonasa.amount },
    { key: "FRL", rate: current.frl.rate, amount: (month) => month.frl.amount },
    { key: "IRPF", amount: (month) => month.irpf.amount },
  ]);
  const annualNetSalary = sumOf(year.map((month) => month.net));

  return {
    country: "UY",
    currency: "UYU",
    grossMonthly: gross,
    netMonthly: current.net,
    totalDeductions: current.deductions,
    effectiveDiscountPct: share(current.deductions, gross),
    deductions,
    annualGross: sumOf(year.map((month) => month.gross)),
    annualNet: annualNetSalary,
    annualNetSalary,
    notes: [...(current.pension.base < current.gross ? [{ kind: "pensionCap" as const, amount: current.pension.cap }] : []), { kind: "exclusions" }],
  };
}

function ecuadorConcept(item: { concept: EcuadorConcept; rate: number }) {
  return item.concept === "iess" ? concept("Aporte IESS", item.rate) : concept("Impuesto a la renta");
}

function calcEcuador(gross: number, loads: EcuadorLoads, date: string): SalaryResult {
  const current = ecuadorNetSalary({ gross, ...loads, date });
  const year = monthsOf(date).map((month) => ecuadorNetSalary({ gross, ...loads, date: month }));
  const deductions = yearlyItems(
    gross,
    current,
    year,
    current.deductions.map((item, index) => ({ ...ecuadorConcept(item), amount: (month: typeof current) => month.deductions[index].amount })),
  );
  const tax = current.incomeTax;
  const annualNetSalary = sumOf(year.map((month) => month.net));

  return {
    country: "EC",
    currency: "USD",
    grossMonthly: gross,
    netMonthly: current.net,
    totalDeductions: current.totalDeductions,
    effectiveDiscountPct: share(current.totalDeductions, gross),
    deductions,
    annualGross: sumOf(year.map((month) => month.gross)),
    annualNet: annualNetSalary,
    annualNetSalary,
    notes: [
      { kind: "installments", count: tax.months, from: `${date.slice(0, 4)}-${String(tax.firstMonth).padStart(2, "0")}-01`, year: tax.year },
      ...(tax.expenses.counted < loads.expenses ? [{ kind: "expensesCap" as const, amount: tax.expenses.limit }] : []),
      { kind: "exclusions" },
    ],
  };
}

function quantity(value: number | undefined, fallback: number) {
  return value !== undefined && Number.isFinite(value) ? Math.max(0, value) : fallback;
}

function familyOf(input: Partial<Family>): Family {
  return {
    spouse: input.spouse ?? noFamily.spouse,
    children: quantity(input.children, noFamily.children),
    disabledChildren: quantity(input.disabledChildren, noFamily.disabledChildren),
  };
}

function householdOf(input: SalaryInput): Household {
  return { ...familyOf(input), childShare: quantity(input.uyChildShare, childShares.full), otherDeductions: quantity(input.uyOtherDeductions, noOtherDeductions) };
}

function loadsOf(input: SalaryInput): EcuadorLoads {
  return {
    dependents: quantity(input.ecDependents, noLoads.dependents),
    expenses: quantity(input.ecExpenses, noLoads.expenses),
    disability: input.ecDisability ?? noLoads.disability,
  };
}

export function calculateSalary(input: SalaryInput): SalaryResult {
  const gross = quantity(input.grossMonthly, 0);
  const date = input.date ?? today();
  if (input.country === "PE") return calcPeru(gross, input.pePension ?? "afp", input.peAfpPct ?? peruAfpRate);
  if (input.country === "MX") return calcMexico(gross, input.mxAguinaldoDays ?? mexicoAguinaldoDays);
  if (input.country === "CO") return calcColombia(gross);
  if (input.country === "AR") return calcArgentina(gross, familyOf(input), date);
  if (input.country === "EC") return calcEcuador(gross, loadsOf(input), date);
  if (input.country === "BR") return calcBrazil(gross);
  if (input.country === "UY") return calcUruguay(gross, householdOf(input), date);
  return calcChile(gross);
}

export function bonusOf(result: SalaryResult) {
  if (result.bonusBreakdownLabel === undefined || result.annualBonuses === undefined) return null;
  return { label: result.bonusBreakdownLabel, amount: result.annualBonuses };
}

export function yearlyAmount(item: SalaryDeductionItem) {
  return item.annual ?? item.amount * 12;
}

export function yearlyNetSalary(result: SalaryResult) {
  return result.annualNetSalary ?? result.netMonthly * 12;
}

export function salaryToCsv(res: SalaryResult, headers: { item: string; monthly: string; annual: string; pct: string }): string {
  const rows = [
    [headers.item, headers.monthly, headers.annual, headers.pct],
    ["Bruto", res.grossMonthly.toFixed(2), (res.grossMonthly * 12).toFixed(2), "100.0%"],
    ...res.deductions.map((d) => [plainLabel(d), (-d.amount).toFixed(2), (-yearlyAmount(d)).toFixed(2), `${d.pct.toFixed(2)}%`]),
    ["Neto", res.netMonthly.toFixed(2), yearlyNetSalary(res).toFixed(2), `${(100 - res.effectiveDiscountPct).toFixed(2)}%`],
  ];
  const bonus = bonusOf(res);
  return writeCsv(bonus ? [...rows, [bonus.label, "", bonus.amount.toFixed(2), ""]] : rows);
}

function bonusRows(res: SalaryResult): [string, number, number, string][] {
  const bonus = bonusOf(res);
  return bonus ? [[bonus.label, 0, Number(bonus.amount.toFixed(2)), ""]] : [];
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
        ...res.deductions.map((d) => [plainLabel(d), Number((-d.amount).toFixed(2)), Number((-yearlyAmount(d)).toFixed(2)), `${d.pct.toFixed(2)}%`]),
        ["Neto", Number(res.netMonthly.toFixed(2)), Number(yearlyNetSalary(res).toFixed(2)), `${(100 - res.effectiveDiscountPct).toFixed(2)}%`],
        ...bonusRows(res),
      ],
    },
  ]);
}
