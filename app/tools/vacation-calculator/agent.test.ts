import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";
import { argentinaVacations, mexicoVacations, uruguayVacations } from "./logic";

const [vacations] = agentTools("es");

function run(input: Record<string, unknown>) {
  return vacations.run(input, new AbortController().signal);
}

describe("calculate_vacation_pay", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 9, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is one read-only tool that needs the country and the start date", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["calculate_vacation_pay"]);
    expect(vacations.readOnly).toBe(true);
    expect(vacations.input).toMatchObject({
      type: "object",
      required: ["country", "start"],
      properties: {
        country: { enum: ["AR", "MX", "UY"] },
        payKind: { enum: ["monthly", "daily"], default: "monthly" },
        daysPerWeek: { minimum: 1, maximum: 7, default: 5 },
        vacationPremiumRate: { minimum: 25, default: 25 },
      },
    });
  });

  it("gives the days by seniority on 31 December and pays the salary divided by 25 in Argentina", () => {
    expect(run({ country: "AR", start: "2019-03-01", year: 2026, monthlySalary: 1_500_000 })).toEqual({
      country: "AR",
      start: "2019-03-01",
      year: 2026,
      days: 21,
      dayPay: 60_000,
      leavePay: 1_260_000,
      total: 1_260_000,
      argentina: {
        seniority: { years: 7, months: 10, days: 0 },
        daysBySeniority: 21,
        businessDays: 261,
        workedDays: 261,
        minimumWorkedDays: 130.5,
        meetsMinimum: true,
        payDivisor: 25,
      },
      mexico: null,
      uruguay: null,
    });
  });

  it("gives one day for every 20 worked when the worker misses half of the business days", () => {
    expect(run({ country: "AR", start: "2026-07-10", monthlySalary: 1_000_000 })).toMatchObject({
      year: 2026,
      days: 6,
      total: 240_000,
      argentina: { daysBySeniority: 14, workedDays: 125, meetsMinimum: false },
    });
    expect(run({ country: "AR", start: "2026-06-15", monthlySalary: 2_000_000, daysPerWeek: 6 })).toMatchObject({
      days: 14,
      argentina: { businessDays: 313, workedDays: 172, minimumWorkedDays: 156.5, meetsMinimum: true },
    });
  });

  it("adds the vacation premium in Mexico and splits it at 15 UMA for income tax", () => {
    expect(run({ country: "MX", start: "2023-03-15", monthlySalary: 15000 })).toEqual({
      country: "MX",
      start: "2023-03-15",
      year: 2026,
      days: 16,
      dayPay: 500,
      leavePay: 8000,
      total: 10000,
      argentina: null,
      mexico: {
        anniversary: "2026-03-15",
        yearsOfService: 3,
        premiumRate: 25,
        vacationPremium: 2000,
        uma: 117.31,
        exemptLimit: 1759.65,
        minimumWage: null,
        exemptPremium: 1759.65,
        taxablePremium: 240.35,
      },
      uruguay: null,
    });
    expect(run({ country: "MX", start: "2020-01-20", year: 2026, monthlySalary: 30000, vacationPremiumRate: 50 })).toMatchObject({
      days: 22,
      total: 33000,
      mexico: { uma: 113.14, exemptPremium: 1697.1, taxablePremium: 9302.9 },
    });
  });

  it("adds the salario vacacional on the net day pay in Uruguay, with the children and the spouse in the discount", () => {
    expect(run({ country: "UY", start: "2015-06-01", monthlySalary: 90000, children: 2 })).toEqual({
      country: "UY",
      start: "2015-06-01",
      year: 2026,
      days: 22,
      dayPay: 3000,
      leavePay: 66000,
      total: 117918.97,
      argentina: null,
      mexico: null,
      uruguay: {
        payKind: "monthly",
        seniority: { years: 11, months: 7, days: 0 },
        daysPerYear: 22,
        worked: { months: 12, days: 0 },
        workedDays: null,
        workedDaysEstimated: false,
        discountRate: 21.33,
        netDayPay: 2359.95,
        vacationPayPercent: 100,
        vacationPay: 51918.97,
      },
    });
    expect(run({ country: "UY", start: "2015-06-01", monthlySalary: 90000, spouse: true })).toMatchObject({ total: 115286.16, uruguay: { discountRate: 25.32 } });
  });

  it("counts a Uruguayan day worker's leave over the days worked, estimated from the days a week when left out", () => {
    expect(run({ country: "UY", start: "2022-01-01", payKind: "daily", dailyWage: 1500, daysPerWeek: 3 })).toMatchObject({
      days: 10.89,
      dayPay: 1500,
      leavePay: 16329.6,
      total: 29458.6,
      uruguay: { payKind: "daily", daysPerYear: 21, workedDays: 155.52, workedDaysEstimated: true, netDayPay: 1206, vacationPay: 13129 },
    });
    expect(run({ country: "UY", start: "2022-01-01", payKind: "daily", dailyWage: 1500, daysPerWeek: 3, workedDays: 140.5 })).toMatchObject({
      days: 9.84,
      total: 26613.51,
      uruguay: { workedDays: 140.5, workedDaysEstimated: false },
    });
  });

  it("gives what the page shows for the same details", () => {
    const argentina = argentinaVacations({ start: "2015-09-21", year: 2027, monthlySalary: 2_345_678.9, daysPerWeek: 6 });
    expect(run({ country: "AR", start: "2015-09-21", year: 2027, monthlySalary: 2_345_678.9, daysPerWeek: 6 })).toMatchObject({
      days: argentina.days,
      dayPay: argentina.dayPay,
      total: argentina.total,
      argentina: { seniority: argentina.seniority, businessDays: argentina.businessDays },
    });
    const mexico = mexicoVacations({ start: "2011-11-30", year: 2027, monthlySalary: 41_234.56, premiumRate: 37.5 });
    expect(run({ country: "MX", start: "2011-11-30", year: 2027, monthlySalary: 41_234.56, vacationPremiumRate: 37.5 })).toMatchObject({
      days: mexico.days,
      dayPay: mexico.dayPay,
      leavePay: mexico.pay,
      total: mexico.total,
      mexico: { vacationPremium: mexico.premium, exemptPremium: mexico.exempt, taxablePremium: mexico.taxed },
    });
    const pay = { kind: "daily" as const, wage: 1734.5, variable: 0, daysPerWeek: 6 };
    const uruguay = uruguayVacations({ start: "2026-04-20", year: 2026, pay, workedDays: null, children: 1, spouse: true, date: "2026-12-09" });
    expect(run({ country: "UY", start: "2026-04-20", payKind: "daily", dailyWage: 1734.5, daysPerWeek: 6, children: 1, spouse: true })).toMatchObject({
      days: uruguay.days,
      leavePay: uruguay.leavePay,
      total: uruguay.total,
      uruguay: { workedDays: uruguay.jornales, discountRate: uruguay.discount.rate, vacationPay: uruguay.vacationPay },
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({ start: "2020-01-01", monthlySalary: 1000 })).toEqual({ error: "Set country to one of AR, MX, UY." });
    expect(run({ country: "AR", monthlySalary: 1000 })).toEqual({ error: "Send start as a real date written YYYY-MM-DD, like 2026-12-31." });
    expect(run({ country: "AR", start: "2020-01-01" })).toEqual({ error: "Send monthlySalary as a number from 0 to under 1,000,000,000, like 1000000." });
    expect(run({ country: "AR", start: "2020-01-01", monthlySalary: 1000, year: 2028 })).toEqual({
      error: "Send year as a whole number from 2020 to 2027, or leave it out.",
    });
    expect(run({ country: "AR", start: "2027-03-01", monthlySalary: 1000 })).toEqual({
      error: "year comes before the start date: send the start date's year or a later one.",
    });
    expect(run({ country: "AR", start: "2020-01-01", monthlySalary: 1000, daysPerWeek: 7 })).toEqual({ error: "Set daysPerWeek to one of 5, 6, or leave it out." });
    expect(run({ country: "MX", start: "2020-01-01", monthlySalary: 15000, year: 2025 })).toEqual({
      error: "Send year as a whole number from 2026 to 2027, or leave it out.",
    });
    expect(run({ country: "MX", start: "2026-03-01", monthlySalary: 15000 })).toEqual({
      error: "In Mexico vacation comes with each full year of service: send a year after the start date's, the first anniversary is 2027-03-01.",
    });
    expect(run({ country: "MX", start: "2020-01-01", monthlySalary: 15000, vacationPremiumRate: 20 })).toEqual({
      error: "Send vacationPremiumRate in percent from 25 to 100, or leave it out for the legal 25.",
    });
    expect(run({ country: "UY", start: "2020-01-01" })).toEqual({ error: "Send monthlySalary as a number from 0 to under 1,000,000,000, like 50000." });
    expect(run({ country: "UY", start: "2020-01-01", payKind: "daily", monthlySalary: 50000 })).toEqual({
      error: "Send dailyWage as a number from 0 to under 1,000,000,000, like 2000.",
    });
    expect(run({ country: "UY", start: "2020-01-01", payKind: "weekly", monthlySalary: 50000 })).toEqual({ error: "Set payKind to one of monthly, daily, or leave it out." });
    expect(run({ country: "UY", start: "2020-01-01", payKind: "daily", dailyWage: 1500, daysPerWeek: 8 })).toEqual({
      error: "Send daysPerWeek as a whole number from 1 to 7, or leave it out.",
    });
    expect(run({ country: "UY", start: "2020-01-01", monthlySalary: 50000, children: 1.5 })).toEqual({ error: "Send children as a whole number, 0 or more, or leave it out." });
    expect(run({ country: "UY", start: "2027-02-01", monthlySalary: 50000 })).toEqual({
      error: "year comes before the start date: send the start date's year or a later one.",
    });
  });
});
