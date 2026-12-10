import incomeTaxJson from "../../data/ar/income-tax.json";
import laborJson from "../../data/ar/labor.json";
import { currentValue, fraction, inForce, readData, startOf, today } from "./country-data";

export type Half = 1 | 2;

export type DaysPerWeek = 5 | 6;

export type Reason = "resignation" | "dismissal";

export const reasons: readonly Reason[] = ["resignation", "dismissal"];

export type Span = { years: number; months: number; days: number };

export type ExitConcept = "severance" | "notice" | "noticeSac" | "integration" | "integrationSac" | "workedDays" | "sac" | "vacations" | "pendingVacations";

export type SalaryConcept = "pension" | "pami" | "health" | "incomeTax";

export type Item<C extends string = ExitConcept> = {
  concept: C;
  amount: number;
  base: number;
  rate?: number;
  divisor?: number;
  days?: number;
  periodDays?: number;
  months?: number;
};

const labor = readData("ar/labor.json", laborJson);

const incomeTax = readData("ar/income-tax.json", incomeTaxJson);

const sacRules = currentValue(labor.sac);

const vacationRules = currentValue(labor.vacations);

const noticeRules = currentValue(labor.notice);

const severanceRules = currentValue(labor.severance);

const contributionRates = currentValue(labor.contributions);

const withholdingRules = currentValue(incomeTax.withholding);

export const probationMonths = currentValue(labor.probationMonths);

export const workerNoticeDays = noticeRules.workerDays;

const monthsPerYear = 12;

const monthsPerHalf = monthsPerYear / 2;

const sacDivisor = monthsPerHalf / fraction(sacRules.share);

const dayMs = 86_400_000;

function round(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function sumOf(items: readonly { amount: number }[]) {
  return round(items.reduce((sum, item) => sum + item.amount, 0));
}

function count(value: number | null | undefined) {
  return Math.max(0, Math.floor(value ?? 0));
}

function parts(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

function dateOf(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function lastDayOfMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function shiftDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * dayMs).toISOString().slice(0, 10);
}

function addMonths(date: string, months: number) {
  const { year, month, day } = parts(date);
  const index = year * monthsPerYear + month - 1 + months;
  const nextYear = Math.floor(index / monthsPerYear);
  const nextMonth = (index % monthsPerYear) + 1;
  return dateOf(nextYear, nextMonth, Math.min(day, lastDayOfMonth(nextYear, nextMonth)));
}

function later(a: string, b: string) {
  return a > b ? a : b;
}

function earlier(a: string, b: string) {
  return a < b ? a : b;
}

function dayNumber(date: string) {
  return Math.round(Date.parse(`${date}T00:00:00Z`) / dayMs);
}

function daysBetween(from: string, to: string) {
  return to < from ? 0 : dayNumber(to) - dayNumber(from) + 1;
}

export function serviceTime(from: string, to: string): Span {
  if (to < from) return { years: 0, months: 0, days: 0 };
  const after = shiftDays(to, 1);
  const a = parts(from);
  const b = parts(after);
  let months = (b.year - a.year) * monthsPerYear + b.month - a.month;
  while (months > 0 && addMonths(from, months) > after) months -= 1;
  return { years: Math.floor(months / monthsPerYear), months: months % monthsPerYear, days: dayNumber(after) - dayNumber(addMonths(from, months)) };
}

function exceeds(span: Span, years: number) {
  return span.years > years || (span.years === years && (span.months > 0 || span.days > 0));
}

function byService<T extends { upTo: number | null }>(rows: readonly T[], span: Span) {
  return rows.find((row) => row.upTo === null || !exceeds(span, row.upTo)) ?? rows[rows.length - 1];
}

export function vacationDaysFor(seniority: Span) {
  return byService(vacationRules.scale, seniority).days;
}

export function vacationDayPay(monthlySalary: number) {
  return round(monthlySalary / vacationRules.payDivisor);
}

export function noticeMonthsFor(seniority: Span) {
  return byService(noticeRules.employer, seniority).months;
}

export function severanceYears(service: Span) {
  const extraYear = service.months > severanceRules.fractionMonths || (service.months === severanceRules.fractionMonths && service.days > 0);
  return service.years + (extraYear ? 1 : 0);
}

export function inProbation(start: string, end: string, months: number = probationMonths) {
  return end < addMonths(start, months);
}

export function halfOf(date: string): Half {
  return parts(date).month <= monthsPerHalf ? 1 : 2;
}

export function semesterOf(year: number, half: Half) {
  const firstMonth = half === 1 ? 1 : monthsPerHalf + 1;
  const lastMonth = firstMonth + monthsPerHalf - 1;
  const from = dateOf(year, firstMonth, 1);
  const to = dateOf(year, lastMonth, lastDayOfMonth(year, lastMonth));
  return { year, half, from, to, days: daysBetween(from, to), due: `${year}-${half === 1 ? sacRules.firstHalfDue : sacRules.secondHalfDue}` };
}

export type SacInput = { year: number; half: Half; bestSalary: number; start?: string | null; end?: string | null };

export function calculateSac(input: SacInput) {
  const semester = semesterOf(input.year, input.half);
  const days = daysBetween(later(input.start ?? semester.from, semester.from), earlier(input.end ?? semester.to, semester.to));
  return {
    semester,
    base: input.bestSalary,
    rate: sacRules.share,
    days,
    periodDays: semester.days,
    proportional: days < semester.days,
    total: round((input.bestSalary * fraction(sacRules.share) * days) / semester.days),
  };
}

export type Sac = ReturnType<typeof calculateSac>;

function scheduleDays(from: string, to: string, perWeek: DaysPerWeek) {
  let days = 0;
  for (let day = from; day <= to; day = shiftDays(day, 1)) {
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    if (weekday >= 1 && weekday <= perWeek) days += 1;
  }
  return days;
}

export type VacationInput = {
  start: string;
  year: number;
  monthlySalary: number;
  daysPerWeek?: DaysPerWeek;
  workedDays?: number | null;
  businessDays?: number | null;
};

export function calculateVacations(input: VacationInput) {
  const from = dateOf(input.year, 1, 1);
  const to = dateOf(input.year, 12, 31);
  const seniority = serviceTime(input.start, to);
  const fullDays = vacationDaysFor(seniority);
  const perWeek = input.daysPerWeek ?? 5;
  const businessDays = input.businessDays ?? scheduleDays(from, to, perWeek);
  const workedDays = input.workedDays ?? scheduleDays(later(input.start, from), to, perWeek);
  const minimumDays = businessDays * fraction(vacationRules.minimumWorked);
  const complete = workedDays >= minimumDays;
  const days = complete ? fullDays : Math.floor(workedDays / vacationRules.workedDaysPerDay);
  const dayPay = vacationDayPay(input.monthlySalary);
  return {
    year: input.year,
    seniority,
    fullDays,
    businessDays,
    workedDays,
    minimumDays,
    complete,
    days,
    base: input.monthlySalary,
    divisor: vacationRules.payDivisor,
    dayPay,
    total: round(dayPay * days),
  };
}

export type Vacations = ReturnType<typeof calculateVacations>;

export type UnusedVacationInput = { start: string; end: string; monthlySalary: number };

export function unusedVacations(input: UnusedVacationInput) {
  const { year } = parts(input.end);
  const from = dateOf(year, 1, 1);
  const to = dateOf(year, 12, 31);
  const seniority = serviceTime(input.start, to);
  const fullDays = vacationDaysFor(seniority);
  const workedDays = daysBetween(later(input.start, from), input.end);
  const yearDays = daysBetween(from, to);
  const days = round((fullDays * workedDays) / yearDays);
  const dayPay = vacationDayPay(input.monthlySalary);
  return {
    year,
    seniority,
    fullDays,
    workedDays,
    yearDays,
    days,
    base: input.monthlySalary,
    divisor: vacationRules.payDivisor,
    dayPay,
    total: round(dayPay * days),
  };
}

export type UnusedVacations = ReturnType<typeof unusedVacations>;

export function severanceBase(bestSalary: number, cap: number | null = null) {
  const floor = round(bestSalary * fraction(severanceRules.capFloor));
  const base = cap === null ? bestSalary : Math.max(Math.min(bestSalary, cap), floor);
  return { best: bestSalary, cap, floor, base: round(base), capped: base < bestSalary, floored: cap !== null && cap < floor };
}

export type Severance = ReturnType<typeof severanceBase> & { years: number; months: number };

export type ExitInput = {
  start: string;
  end: string;
  monthlySalary: number;
  bestSemesterSalary?: number | null;
  pendingVacationDays?: number | null;
};

export type DismissalInput = ExitInput & {
  bestSalary?: number | null;
  cap?: number | null;
  noticeGiven?: boolean;
  probationMonths?: number | null;
};

export type SettlementInput = DismissalInput & { reason: Reason };

export type Settlement = {
  reason: Reason;
  service: Span;
  probation: boolean;
  severance: Severance | null;
  items: Item[];
  total: number;
};

function finalPay(input: ExitInput): Item[] {
  const { year, month } = parts(input.end);
  const monthDays = lastDayOfMonth(year, month);
  const workedDays = daysBetween(later(input.start, dateOf(year, month, 1)), input.end);
  const sac = calculateSac({ year, half: halfOf(input.end), bestSalary: input.bestSemesterSalary ?? input.monthlySalary, start: input.start, end: input.end });
  const vacations = unusedVacations(input);
  const pendingDays = Math.max(0, input.pendingVacationDays ?? 0);
  const items: Item[] = [
    { concept: "workedDays", base: input.monthlySalary, days: workedDays, periodDays: monthDays, amount: round((input.monthlySalary * workedDays) / monthDays) },
    { concept: "sac", base: sac.base, rate: sac.rate, days: sac.days, periodDays: sac.periodDays, amount: sac.total },
    { concept: "vacations", base: vacations.base, divisor: vacations.divisor, days: vacations.days, amount: vacations.total },
  ];
  if (pendingDays > 0) {
    items.push({ concept: "pendingVacations", base: input.monthlySalary, divisor: vacationRules.payDivisor, days: pendingDays, amount: round(vacationDayPay(input.monthlySalary) * pendingDays) });
  }
  return items;
}

function withoutNotice(input: DismissalInput, service: Span): Item[] {
  const months = noticeMonthsFor(service);
  const notice = round(input.monthlySalary * months);
  const items: Item[] = [
    { concept: "notice", base: input.monthlySalary, months, amount: notice },
    { concept: "noticeSac", base: notice, divisor: sacDivisor, amount: round(notice / sacDivisor) },
  ];
  const { year, month, day } = parts(input.end);
  const monthDays = lastDayOfMonth(year, month);
  const rest = monthDays - day;
  if (rest > 0) {
    const integration = round((input.monthlySalary * rest) / monthDays);
    items.push(
      { concept: "integration", base: input.monthlySalary, days: rest, periodDays: monthDays, amount: integration },
      { concept: "integrationSac", base: integration, divisor: sacDivisor, amount: round(integration / sacDivisor) },
    );
  }
  return items;
}

export function calculateDismissal(input: DismissalInput): Settlement {
  const service = serviceTime(input.start, input.end);
  const probation = inProbation(input.start, input.end, input.probationMonths ?? probationMonths);
  const years = severanceYears(service);
  const severance = probation ? null : { ...severanceBase(input.bestSalary ?? input.monthlySalary, input.cap ?? null), years, months: Math.max(years, severanceRules.minimumMonths) };
  const items: Item[] = [];
  if (severance) items.push({ concept: "severance", base: severance.base, months: severance.months, amount: round(severance.base * severance.months) });
  if (!probation && !input.noticeGiven) items.push(...withoutNotice(input, service));
  items.push(...finalPay(input));
  return { reason: "dismissal", service, probation, severance, items, total: sumOf(items) };
}

export function settle(input: SettlementInput): Settlement {
  if (input.reason === "dismissal") return calculateDismissal(input);
  const items = finalPay(input);
  return {
    reason: input.reason,
    service: serviceTime(input.start, input.end),
    probation: inProbation(input.start, input.end, input.probationMonths ?? probationMonths),
    severance: null,
    items,
    total: sumOf(items),
  };
}

type Family = { spouse: boolean; children: number; disabledChildren: number };

export type NetSalaryInput = { gross: number; date?: string; spouse?: boolean; children?: number; disabledChildren?: number };

const contributionConcepts = ["pension", "pami", "health"] as const;

const deductionKeys = ["nonTaxable", "spouse", "child", "disabledChild", "employeeSpecial"] as const;

type Deductions = Record<(typeof deductionKeys)[number], number>;

function contributionBase(gross: number, date: string) {
  const { minimum, maximum } = inForce(labor.contributionBase, date).value;
  return Math.min(Math.max(gross, minimum), maximum);
}

function contributionsOn(gross: number, date: string) {
  const base = contributionBase(gross, date);
  return contributionConcepts.reduce((sum, concept) => sum + base * fraction(contributionRates[concept]), 0);
}

function accumulated(year: number, months: number) {
  const deductions: Deductions = { nonTaxable: 0, spouse: 0, child: 0, disabledChild: 0, employeeSpecial: 0 };
  let limits: number[] = [];
  let rates: number[] = [];
  for (let month = 1; month <= months; month += 1) {
    const date = dateOf(year, month, 1);
    const yearly = inForce(incomeTax.deductions, date).value;
    for (const key of deductionKeys) deductions[key] += yearly[key] / monthsPerYear;
    const brackets = inForce(incomeTax.brackets, date).value;
    limits = brackets.map((row, index) => (limits[index] ?? 0) + (row.upTo === null ? Number.POSITIVE_INFINITY : row.upTo / monthsPerYear));
    rates = brackets.map((row) => row.rate);
  }
  return { deductions, limits, rates };
}

export function withholdingTable(date: string) {
  const { year, month } = parts(date);
  const table = accumulated(year, month);
  return {
    months: month,
    deductions: Object.fromEntries(deductionKeys.map((key) => [key, round(table.deductions[key])])) as Deductions,
    brackets: table.limits.map((limit, index) => ({ upTo: Number.isFinite(limit) ? round(limit) : null, rate: table.rates[index] })),
    deductionsFrom: startOf(inForce(incomeTax.deductions, date)),
    bracketsFrom: startOf(inForce(incomeTax.brackets, date)),
  };
}

export type WithholdingTable = ReturnType<typeof withholdingTable>;

function bandTax(taxable: number, limits: readonly number[], rates: readonly number[]) {
  let tax = 0;
  let floor = 0;
  limits.forEach((limit, index) => {
    if (taxable > floor) tax += (Math.min(taxable, limit) - floor) * fraction(rates[index]);
    floor = limit;
  });
  return tax;
}

function taxUntil(gross: number, year: number, months: number, family: Family) {
  const table = accumulated(year, months);
  const sacShare = 1 + 1 / withholdingRules.sacDivisor;
  let grossTotal = 0;
  let contributionsTotal = 0;
  for (let month = 1; month <= months; month += 1) {
    grossTotal += gross * sacShare;
    contributionsTotal += contributionsOn(gross, dateOf(year, month, 1)) * sacShare;
  }
  const { nonTaxable, spouse, child, disabledChild, employeeSpecial } = table.deductions;
  const personal = nonTaxable + employeeSpecial + (family.spouse ? spouse : 0) + family.children * child + family.disabledChildren * disabledChild;
  const deductions = personal * (1 + 1 / withholdingRules.extraDeductionDivisor);
  const taxable = Math.max(0, grossTotal - contributionsTotal - deductions);
  return { gross: grossTotal, contributions: contributionsTotal, deductions, taxable, tax: bandTax(taxable, table.limits, table.rates) };
}

export function calculateNetSalary(input: NetSalaryInput) {
  const { year, month } = parts(input.date ?? today());
  const period = dateOf(year, month, 1);
  const family: Family = { spouse: input.spouse ?? false, children: count(input.children), disabledChildren: count(input.disabledChildren) };
  const bases = inForce(labor.contributionBase, period);
  const base = round(contributionBase(input.gross, period));
  const contributions: Item<SalaryConcept>[] = contributionConcepts.map((concept) => ({
    concept,
    base,
    rate: contributionRates[concept],
    amount: round(base * fraction(contributionRates[concept])),
  }));
  const current = taxUntil(input.gross, year, month, family);
  const previous = taxUntil(input.gross, year, month - 1, family);
  const withheld = round(round(current.tax) - round(previous.tax));
  const deductions: Item<SalaryConcept>[] = [...contributions, { concept: "incomeTax", base: input.gross, amount: withheld }];
  const totalDeductions = sumOf(deductions);
  return {
    period,
    gross: input.gross,
    contributionBase: { ...bases.value, from: startOf(bases), base, raised: input.gross < bases.value.minimum, capped: input.gross > bases.value.maximum },
    incomeTax: {
      months: month,
      gross: round(current.gross),
      contributions: round(current.contributions),
      deductions: round(current.deductions),
      taxable: round(current.taxable),
      tax: round(current.tax),
      previousTax: round(previous.tax),
      amount: withheld,
      deductionsFrom: startOf(inForce(incomeTax.deductions, period)),
      bracketsFrom: startOf(inForce(incomeTax.brackets, period)),
    },
    deductions,
    totalDeductions,
    net: round(input.gross - totalDeductions),
  };
}

export type NetSalary = ReturnType<typeof calculateNetSalary>;
