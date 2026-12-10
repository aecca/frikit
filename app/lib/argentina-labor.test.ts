import { describe, expect, it } from "vitest";
import {
  calculateDismissal,
  calculateNetSalary,
  calculateSac,
  calculateVacations,
  inProbation,
  noticeMonthsFor,
  probationMonths,
  serviceTime,
  settle,
  severanceBase,
  severanceYears,
  unusedVacations,
  vacationDayPay,
  vacationDaysFor,
  withholdingTable,
  workerNoticeDays,
} from "./argentina-labor";

const dismissal = { start: "2019-03-01", end: "2026-04-15", monthlySalary: 1_500_000, bestSalary: 1_600_000 };

function concepts(items: readonly { concept: string }[]) {
  return items.map((item) => item.concept);
}

describe("SAC", () => {
  it("pays half the best monthly pay of a whole half-year, due on 30 June and 18 December (LCT arts. 121 and 122)", () => {
    const first = calculateSac({ year: 2026, half: 1, bestSalary: 1_200_000, start: "2020-01-01" });
    expect(first).toMatchObject({ rate: 50, days: 181, periodDays: 181, proportional: false, total: 600_000 });
    expect(first.semester).toMatchObject({ from: "2026-01-01", to: "2026-06-30", due: "2026-06-30" });
    const second = calculateSac({ year: 2026, half: 2, bestSalary: 1_200_000 });
    expect(second).toMatchObject({ days: 184, periodDays: 184, total: 600_000 });
    expect(second.semester).toMatchObject({ from: "2026-07-01", to: "2026-12-31", due: "2026-12-18" });
    expect(calculateSac({ year: 2028, half: 1, bestSalary: 1_200_000 }).periodDays).toBe(182);
  });

  it("pays in proportion to the days worked in the half-year (Ley 23.041 art. 1, Decreto 1078/84)", () => {
    expect(calculateSac({ year: 2026, half: 2, bestSalary: 900_000, start: "2026-08-15" })).toMatchObject({ days: 139, periodDays: 184, proportional: true, total: 339_945.65 });
  });

  it("pays the part of the half-year worked up to the last day (LCT art. 123)", () => {
    expect(calculateSac({ year: 2026, half: 1, bestSalary: 1_000_000, start: "2019-03-01", end: "2026-03-31" })).toMatchObject({ days: 90, total: 248_618.78 });
    expect(calculateSac({ year: 2026, half: 2, bestSalary: 1_000_000, end: "2026-06-30" }).total).toBe(0);
  });
});

describe("vacations", () => {
  it("gives 14, 21, 28 or 35 days by the years of service on 31 December (LCT art. 150)", () => {
    expect(vacationDaysFor({ years: 5, months: 0, days: 0 })).toBe(14);
    expect(vacationDaysFor({ years: 5, months: 0, days: 1 })).toBe(21);
    expect(vacationDaysFor({ years: 10, months: 0, days: 0 })).toBe(21);
    expect(vacationDaysFor({ years: 10, months: 6, days: 0 })).toBe(28);
    expect(vacationDaysFor({ years: 20, months: 0, days: 0 })).toBe(28);
    expect(vacationDaysFor({ years: 21, months: 0, days: 0 })).toBe(35);
    expect(calculateVacations({ start: "2016-03-01", year: 2026, monthlySalary: 1_000_000 })).toMatchObject({
      seniority: { years: 10, months: 10, days: 0 },
      fullDays: 28,
      complete: true,
      days: 28,
      total: 1_120_000,
    });
  });

  it("needs half of the year's business days worked, or gives one day per 20 worked (LCT arts. 151 and 153)", () => {
    expect(calculateVacations({ start: "2026-07-01", year: 2026, monthlySalary: 1_000_000 })).toMatchObject({
      businessDays: 261,
      workedDays: 132,
      minimumDays: 130.5,
      complete: true,
      days: 14,
      total: 560_000,
    });
    expect(calculateVacations({ start: "2026-07-10", year: 2026, monthlySalary: 1_000_000 })).toMatchObject({ workedDays: 125, complete: false, days: 6, total: 240_000 });
    expect(calculateVacations({ start: "2026-07-10", year: 2026, monthlySalary: 1_000_000, daysPerWeek: 6 })).toMatchObject({
      businessDays: 313,
      workedDays: 150,
      complete: false,
      days: 7,
      total: 280_000,
    });
    expect(calculateVacations({ start: "2020-01-01", year: 2026, monthlySalary: 1_000_000, workedDays: 100, businessDays: 250 })).toMatchObject({
      minimumDays: 125,
      complete: false,
      days: 5,
      total: 200_000,
    });
  });

  it("pays a day of rest as the monthly salary divided by 25 (LCT art. 155)", () => {
    expect(vacationDayPay(1_234_567)).toBe(49_382.68);
    expect(calculateVacations({ start: "2025-01-01", year: 2026, monthlySalary: 1_234_567 })).toMatchObject({ days: 14, dayPay: 49_382.68, total: 691_357.52 });
  });

  it("pays the unused days in proportion to the part of the year worked (LCT art. 156)", () => {
    expect(unusedVacations({ start: "2019-03-01", end: "2026-04-30", monthlySalary: 1_500_000 })).toMatchObject({
      fullDays: 21,
      workedDays: 120,
      yearDays: 365,
      days: 6.9,
      dayPay: 60_000,
      total: 414_000,
    });
  });
});

describe("dismissal without cause", () => {
  it("adds severance, notice, the rest of the month, their SAC, the days worked, the SAC and the vacations (LCT arts. 123, 156, 231 to 233 and 245)", () => {
    const result = calculateDismissal(dismissal);
    expect(result.service).toEqual({ years: 7, months: 1, days: 15 });
    expect(result.probation).toBe(false);
    expect(result.items).toEqual([
      { concept: "severance", base: 1_600_000, months: 7, amount: 11_200_000 },
      { concept: "notice", base: 1_500_000, months: 2, amount: 3_000_000 },
      { concept: "noticeSac", base: 3_000_000, divisor: 12, amount: 250_000 },
      { concept: "integration", base: 1_500_000, days: 15, periodDays: 30, amount: 750_000 },
      { concept: "integrationSac", base: 750_000, divisor: 12, amount: 62_500 },
      { concept: "workedDays", base: 1_500_000, days: 15, periodDays: 30, amount: 750_000 },
      { concept: "sac", base: 1_500_000, rate: 50, days: 105, periodDays: 181, amount: 435_082.87 },
      { concept: "vacations", base: 1_500_000, divisor: 25, days: 6.04, amount: 362_400 },
    ]);
    expect(result.total).toBe(16_809_982.87);
  });

  it("counts a rest of more than three months as a whole year (LCT art. 245)", () => {
    expect(severanceYears(serviceTime("2023-01-01", "2026-03-31"))).toBe(3);
    expect(severanceYears(serviceTime("2023-01-01", "2026-04-01"))).toBe(4);
  });

  it("gives one month of notice up to five years of service and two after, and 15 days from the worker (LCT art. 231)", () => {
    expect(noticeMonthsFor(serviceTime("2021-04-16", "2026-04-15"))).toBe(1);
    expect(noticeMonthsFor(serviceTime("2021-04-15", "2026-04-15"))).toBe(2);
    expect(workerNoticeDays).toBe(15);
  });

  it("caps the base at the collective agreement's cap, but never below 67% of the pay (LCT art. 245, Ley 27.802)", () => {
    expect(severanceBase(5_000_000)).toMatchObject({ base: 5_000_000, capped: false, floored: false });
    expect(severanceBase(5_000_000, 6_000_000)).toMatchObject({ base: 5_000_000, capped: false, floored: false });
    expect(severanceBase(5_000_000, 4_000_000)).toMatchObject({ base: 4_000_000, capped: true, floored: false });
    expect(severanceBase(5_000_000, 2_000_000)).toMatchObject({ floor: 3_350_000, base: 3_350_000, capped: true, floored: true });
    expect(calculateDismissal({ ...dismissal, cap: 1_000_000 }).items[0]).toEqual({ concept: "severance", base: 1_072_000, months: 7, amount: 7_504_000 });
  });

  it("owes no severance, notice or rest of the month during the six months of probation (LCT arts. 92 bis, 231 and 233)", () => {
    expect(probationMonths).toBe(6);
    expect(inProbation("2026-03-01", "2026-08-31")).toBe(true);
    expect(inProbation("2026-03-01", "2026-09-01")).toBe(false);
    const during = calculateDismissal({ start: "2026-03-01", end: "2026-08-31", monthlySalary: 1_000_000 });
    expect(during.probation).toBe(true);
    expect(during.severance).toBeNull();
    expect(concepts(during.items)).toEqual(["workedDays", "sac", "vacations"]);
    const after = calculateDismissal({ start: "2026-03-01", end: "2026-09-01", monthlySalary: 1_000_000 });
    expect(after.probation).toBe(false);
    expect(after.items.slice(0, 5)).toEqual([
      { concept: "severance", base: 1_000_000, months: 1, amount: 1_000_000 },
      { concept: "notice", base: 1_000_000, months: 1, amount: 1_000_000 },
      { concept: "noticeSac", base: 1_000_000, divisor: 12, amount: 83_333.33 },
      { concept: "integration", base: 1_000_000, days: 29, periodDays: 30, amount: 966_666.67 },
      { concept: "integrationSac", base: 966_666.67, divisor: 12, amount: 80_555.56 },
    ]);
  });

  it("pays at least one month when there was no probation (LCT art. 245)", () => {
    const result = calculateDismissal({ start: "2026-10-01", end: "2026-11-30", monthlySalary: 1_000_000, probationMonths: 0 });
    expect(result.severance).toMatchObject({ years: 0, months: 1 });
    expect(result.items[0]).toEqual({ concept: "severance", base: 1_000_000, months: 1, amount: 1_000_000 });
  });

  it("drops the notice when it was given and the rest of the month when the month is over (LCT arts. 232 and 233)", () => {
    expect(concepts(calculateDismissal({ ...dismissal, noticeGiven: true }).items)).toEqual(["severance", "workedDays", "sac", "vacations"]);
    expect(concepts(calculateDismissal({ ...dismissal, end: "2026-04-30" }).items)).toEqual(["severance", "notice", "noticeSac", "workedDays", "sac", "vacations"]);
  });
});

describe("settlement", () => {
  it("pays the days worked, the SAC and the vacations on a resignation", () => {
    const result = settle({ reason: "resignation", start: "2019-03-01", end: "2026-04-15", monthlySalary: 1_500_000, pendingVacationDays: 10 });
    expect(result.severance).toBeNull();
    expect(result.items).toEqual([
      { concept: "workedDays", base: 1_500_000, days: 15, periodDays: 30, amount: 750_000 },
      { concept: "sac", base: 1_500_000, rate: 50, days: 105, periodDays: 181, amount: 435_082.87 },
      { concept: "vacations", base: 1_500_000, divisor: 25, days: 6.04, amount: 362_400 },
      { concept: "pendingVacations", base: 1_500_000, divisor: 25, days: 10, amount: 600_000 },
    ]);
    expect(result.total).toBe(2_147_482.87);
  });

  it("uses the dismissal calculation for a dismissal without cause", () => {
    expect(settle({ reason: "dismissal", ...dismissal })).toEqual(calculateDismissal(dismissal));
  });
});

describe("net salary", () => {
  it("withholds 11% for pension, 3% for PAMI and 3% for health insurance (Ley 24.241 art. 11, Ley 19.032 art. 8, Ley 23.660 art. 16)", () => {
    const result = calculateNetSalary({ gross: 2_000_000, date: "2026-03-15" });
    expect(result.deductions).toEqual([
      { concept: "pension", base: 2_000_000, rate: 11, amount: 220_000 },
      { concept: "pami", base: 2_000_000, rate: 3, amount: 60_000 },
      { concept: "health", base: 2_000_000, rate: 3, amount: 60_000 },
      { concept: "incomeTax", base: 2_000_000, amount: 0 },
    ]);
    expect(result.totalDeductions).toBe(340_000);
    expect(result.net).toBe(1_660_000);
  });

  it("keeps the contributions between the minimum and maximum bases of the month (Ley 24.241 art. 9)", () => {
    const high = calculateNetSalary({ gross: 6_000_000, date: "2026-12-10" });
    expect(high.contributionBase).toMatchObject({ minimum: 152_838.61, maximum: 4_967_183.95, from: "2026-12-01", base: 4_967_183.95, capped: true, raised: false });
    expect(high.deductions.slice(0, 3).map((item) => item.amount)).toEqual([546_390.23, 149_015.52, 149_015.52]);
    const low = calculateNetSalary({ gross: 100_000, date: "2026-01-20" });
    expect(low.contributionBase).toMatchObject({ base: 117_643.93, capped: false, raised: true });
    expect(low.deductions.map((item) => item.amount)).toEqual([12_940.83, 3_529.32, 3_529.32, 0]);
  });

  it("adds one twelfth of ARCA's yearly deductions and brackets each month (Ley de Ganancias arts. 30 and 94)", () => {
    const july = withholdingTable("2026-07-31");
    expect(july.deductions).toMatchObject({ nonTaxable: 3_077_540.53, spouse: 2_898_425.92, child: 1_461_686.77, employeeSpecial: 14_772_194.56 });
    expect(july.brackets.slice(0, 2)).toEqual([
      { upTo: 1_194_761.19, rate: 5 },
      { upTo: 2_389_522.36, rate: 9 },
    ]);
    const december = withholdingTable("2026-12-31");
    expect(december.deductions).toEqual({ nonTaxable: 5_585_736.93, spouse: 5_260_643.86, child: 2_652_961.9, disabledChild: 5_305_923.78, employeeSpecial: 26_811_537.29 });
    expect(december.brackets[0]).toEqual({ upTo: 2_168_491.89, rate: 5 });
    expect(december.brackets.at(-1)).toEqual({ upTo: null, rate: 35 });
  });

  it("withholds the tax of the year so far minus the earlier months, with the SAC by twelfths (RG 4003 Anexo II)", () => {
    const january = calculateNetSalary({ gross: 6_000_000, date: "2026-01-31" });
    expect(january.incomeTax).toMatchObject({
      months: 1,
      gross: 6_500_000,
      contributions: 704_137.85,
      deductions: 2_697_541.03,
      taxable: 3_098_321.12,
      previousTax: 0,
      deductionsFrom: "2026-01-01",
      bracketsFrom: "2026-01-01",
    });
    expect(january.incomeTax.amount).toBeCloseTo(624_876.85, 1);
    const family = calculateNetSalary({ gross: 6_000_000, date: "2026-01-31", spouse: true, children: 2 });
    expect(family.incomeTax.deductions).toBe(3_577_360.42);
    expect(family.incomeTax.amount).toBeCloseTo(388_586.9, 1);
    const december = calculateNetSalary({ gross: 6_000_000, date: "2026-12-10" });
    expect(december.incomeTax).toMatchObject({ months: 12, deductionsFrom: "2026-07-01", bracketsFrom: "2026-07-01" });
    expect(december.incomeTax.taxable).toBeCloseTo(33_127_920.09, 1);
    expect(december.incomeTax.amount).toBeCloseTo(409_648.13, 1);
    expect(december.net).toBeCloseTo(4_745_930.6, 1);
  });
});
