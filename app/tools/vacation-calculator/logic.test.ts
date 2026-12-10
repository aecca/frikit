import { describe, expect, it } from "vitest";
import { anniversaryIn, argentinaVacations, defaultYear, firstYears, mexicoVacations, uruguayVacations, yearsFor } from "./logic";

const date = "2026-12-09";

const monthly = (salary: number) => ({ kind: "monthly" as const, salary, variable: 0 });

const daily = (wage: number, daysPerWeek: number) => ({ kind: "daily" as const, wage, variable: 0, daysPerWeek });

describe("vacations in Argentina", () => {
  it("gives 21 days with more than 5 years on 31 December and pays the salary divided by 25 (LCT arts. 150 and 155)", () => {
    expect(argentinaVacations({ start: "2019-03-01", year: 2026, monthlySalary: 1_500_000, daysPerWeek: 5 })).toMatchObject({
      seniority: { years: 7, months: 10, days: 0 },
      fullDays: 21,
      businessDays: 261,
      workedDays: 261,
      complete: true,
      days: 21,
      dayPay: 60_000,
      total: 1_260_000,
      startsDuring: false,
    });
  });

  it("keeps 14 days at exactly 5 years and moves to 21 the day after", () => {
    expect(argentinaVacations({ start: "2022-01-01", year: 2026, monthlySalary: 1_000_000, daysPerWeek: 5 })).toMatchObject({
      seniority: { years: 5, months: 0, days: 0 },
      days: 14,
    });
    expect(argentinaVacations({ start: "2021-12-31", year: 2026, monthlySalary: 1_000_000, daysPerWeek: 5 })).toMatchObject({
      seniority: { years: 5, months: 0, days: 1 },
      days: 21,
    });
  });

  it("gives the full days to someone who starts mid-year and still works half of the business days (LCT art. 151)", () => {
    expect(argentinaVacations({ start: "2026-06-15", year: 2026, monthlySalary: 2_000_000, daysPerWeek: 6 })).toMatchObject({
      businessDays: 313,
      workedDays: 172,
      minimumDays: 156.5,
      complete: true,
      days: 14,
      dayPay: 80_000,
      total: 1_120_000,
      startsDuring: true,
    });
    expect(argentinaVacations({ start: "2026-06-15", year: 2026, monthlySalary: 2_000_000, daysPerWeek: 5 })).toMatchObject({
      workedDays: 144,
      complete: true,
      days: 14,
    });
  });

  it("gives one day for every 20 worked below half of the business days (LCT art. 153)", () => {
    expect(argentinaVacations({ start: "2026-07-10", year: 2026, monthlySalary: 1_000_000, daysPerWeek: 5 })).toMatchObject({
      businessDays: 261,
      workedDays: 125,
      minimumDays: 130.5,
      complete: false,
      days: 6,
      total: 240_000,
    });
  });
});

describe("vacations in Mexico", () => {
  it("gives 16 days in the third year, pays a thirtieth of the salary a day and adds a 25 % premium (LFT arts. 76 and 80)", () => {
    expect(mexicoVacations({ start: "2023-03-15", year: 2026, monthlySalary: 15000, premiumRate: 25 })).toEqual({
      year: 2026,
      yearsOfService: 3,
      anniversary: "2026-03-15",
      firstAnniversary: "2024-03-15",
      days: 16,
      dayPay: 500,
      pay: 8000,
      premiumRate: 25,
      premium: 2000,
      uma: 117.31,
      exemptDays: 15,
      exemptLimit: 1759.65,
      minimumWage: null,
      exempt: 1759.65,
      taxed: 240.35,
      total: 10000,
    });
  });

  it("leaves the premium free of ISR up to 15 UMA of the anniversary, which in January is still last year's (LISR art. 93 XIV)", () => {
    expect(mexicoVacations({ start: "2020-01-20", year: 2026, monthlySalary: 30000, premiumRate: 50 })).toMatchObject({
      yearsOfService: 6,
      days: 22,
      pay: 22000,
      premium: 11000,
      uma: 113.14,
      exemptLimit: 1697.1,
      exempt: 1697.1,
      taxed: 9302.9,
      total: 33000,
    });
    expect(mexicoVacations({ start: "2025-08-01", year: 2026, monthlySalary: 9000, premiumRate: 25 })).toMatchObject({
      days: 12,
      pay: 3600,
      premium: 900,
      exempt: 900,
      taxed: 0,
      total: 4500,
    });
  });

  it("leaves the legal 25 % premium free of ISR on the general minimum wage, and only warns at the border zone's (LISR art. 93 I)", () => {
    expect(mexicoVacations({ start: "2014-01-20", year: 2026, monthlySalary: 9451.2, premiumRate: 25 })).toMatchObject({ days: 24, dayPay: 315.04, premium: 1890.24, minimumWage: "general", exempt: 1890.24, taxed: 0 });
    expect(mexicoVacations({ start: "2014-01-20", year: 2026, monthlySalary: 12000, premiumRate: 25 })).toMatchObject({ dayPay: 400, minimumWage: "border", exempt: 1697.1, taxed: 702.9 });
  });

  it("follows the table after the fifth year", () => {
    expect(mexicoVacations({ start: "2000-06-01", year: 2026, monthlySalary: 15000, premiumRate: 25 })).toMatchObject({ yearsOfService: 26, days: 30 });
  });

  it("gives nothing before the first anniversary", () => {
    expect(mexicoVacations({ start: "2026-03-01", year: 2026, monthlySalary: 15000, premiumRate: 25 })).toMatchObject({
      yearsOfService: 0,
      firstAnniversary: "2027-03-01",
      days: 0,
      total: 0,
    });
  });

  it("moves a 29 February anniversary to the 28th", () => {
    expect(anniversaryIn("2024-02-29", 2027)).toBe("2027-02-28");
    expect(mexicoVacations({ start: "2024-02-29", year: 2027, monthlySalary: 15000, premiumRate: 25 })).toMatchObject({
      anniversary: "2027-02-28",
      yearsOfService: 3,
      days: 16,
    });
  });
});

describe("leave in Uruguay", () => {
  it("gives 22 days after 11 years, pays a thirtieth of the salary a day and the salario vacacional on the net day (Ley 12.590 arts. 1, 2 and 10, Ley 16.101 art. 4)", () => {
    const result = uruguayVacations({ start: "2015-06-01", year: 2026, pay: monthly(90000), workedDays: null, children: 0, spouse: false, date });
    expect(result).toMatchObject({
      service: { years: 11, months: 7, days: 0 },
      entitlement: { base: 20, extra: 2, total: 22 },
      days: 22,
      dayPay: 3000,
      leavePay: 66000,
      discount: { rate: 23.6 },
      netDayPay: 2291.88,
      vacationPercent: 100,
      vacationPay: 50421.36,
      total: 116421.36,
      estimated: false,
      startsDuring: false,
    });
  });

  it("lowers the discount with children, which cut the IRPF and raise FONASA, and raises it with a spouse in FONASA", () => {
    const children = uruguayVacations({ start: "2015-06-01", year: 2026, pay: monthly(90000), workedDays: null, children: 2, spouse: false, date });
    expect(children).toMatchObject({ discount: { rate: 21.33 }, netDayPay: 2359.95, vacationPay: 51918.97, total: 117918.97 });
    expect(children.discount.payroll.irpf.amount).toBe(211.4);
    const spouse = uruguayVacations({ start: "2015-06-01", year: 2026, pay: monthly(90000), workedDays: null, children: 0, spouse: true, date });
    expect(spouse).toMatchObject({ discount: { rate: 25.32 }, netDayPay: 2240.28, vacationPay: 49286.16, total: 115286.16 });
  });

  it("gives a share of the 20 days for the months worked in the first year (art. 4)", () => {
    expect(uruguayVacations({ start: "2026-03-15", year: 2026, pay: monthly(36000), workedDays: null, children: 0, spouse: false, date })).toMatchObject({
      service: { years: 0, months: 9, days: 17 },
      worked: { months: 9, days: 17 },
      days: 15.94,
      leavePay: 19133.33,
      netDayPay: 964.8,
      vacationPay: 15383.2,
      total: 34516.53,
      startsDuring: true,
    });
  });

  it("counts the leave of a day worker over 300 days worked, estimating them at 4.32 weeks a month when not given (MTSS)", () => {
    expect(uruguayVacations({ start: "2022-01-01", year: 2026, pay: daily(1500, 3), workedDays: null, children: 0, spouse: false, date })).toMatchObject({
      entitlement: { total: 21 },
      jornales: 155.52,
      days: 10.89,
      dayPay: 1500,
      leavePay: 16329.6,
      netDayPay: 1206,
      vacationPay: 13129,
      total: 29458.6,
      estimated: true,
    });
    expect(uruguayVacations({ start: "2022-01-01", year: 2026, pay: daily(1500, 3), workedDays: 140.5, children: 0, spouse: false, date })).toMatchObject({
      jornales: 140.5,
      days: 9.84,
      leavePay: 14752.5,
      vacationPay: 11861.01,
      total: 26613.51,
      estimated: false,
    });
  });
});

describe("years", () => {
  it("offers last year, this year and next, from the first year the data covers", () => {
    expect(firstYears).toEqual({ AR: null, MX: 2026, UY: 1989 });
    expect(yearsFor("UY", 2026)).toEqual([2025, 2026, 2027]);
    expect(yearsFor("AR", 2026)).toEqual([2025, 2026, 2027]);
    expect(yearsFor("MX", 2026)).toEqual([2026, 2027]);
    expect(yearsFor("MX", 2028)).toEqual([2027, 2028, 2029]);
    expect(defaultYear("AR", 2026)).toBe(2026);
    expect(defaultYear("MX", 2026)).toBe(2026);
  });
});
