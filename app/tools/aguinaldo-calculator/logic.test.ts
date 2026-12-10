import { describe, expect, it } from "vitest";
import { argentinaAguinaldo, mexicoAguinaldo, type Pay, paymentOptions, periodOf, previousPeriod, upcomingPeriod, uruguayAguinaldo } from "./logic";

describe("payments", () => {
  it("pays Argentina's halves by 30 June and 18 December", () => {
    expect(periodOf("AR", "june", 2026)).toEqual({ half: "june", year: 2026, from: "2026-01-01", to: "2026-06-30", payBy: "2026-06-30" });
    expect(periodOf("AR", "december", 2026)).toEqual({ half: "december", year: 2026, from: "2026-07-01", to: "2026-12-31", payBy: "2026-12-18" });
  });

  it("pays Mexico's once a year, before 20 December", () => {
    expect(periodOf("MX", "december", 2026)).toEqual({ half: "december", year: 2026, from: "2026-01-01", to: "2026-12-31", payBy: "2026-12-19" });
    expect(periodOf("MX", "june", 2027)).toEqual(periodOf("MX", "december", 2027));
  });

  it("picks the next payment that has not passed and the one before it", () => {
    expect(upcomingPeriod("AR", "2026-06-30")).toEqual(periodOf("AR", "june", 2026));
    expect(upcomingPeriod("AR", "2026-07-01")).toEqual(periodOf("AR", "december", 2026));
    expect(upcomingPeriod("AR", "2026-12-18")).toEqual(periodOf("AR", "december", 2026));
    expect(upcomingPeriod("AR", "2026-12-19")).toEqual(periodOf("AR", "june", 2027));
    expect(previousPeriod("AR", periodOf("AR", "june", 2027))).toEqual(periodOf("AR", "december", 2026));
    expect(previousPeriod("AR", periodOf("AR", "december", 2026))).toEqual(periodOf("AR", "june", 2026));
    expect(upcomingPeriod("MX", "2026-12-19")).toEqual(periodOf("MX", "december", 2026));
    expect(upcomingPeriod("MX", "2026-12-20")).toEqual(periodOf("MX", "december", 2027));
    expect(previousPeriod("MX", periodOf("MX", "december", 2027))).toEqual(periodOf("MX", "december", 2026));
    expect(paymentOptions("AR", "2026-12-09").map((period) => period.payBy)).toEqual(["2026-06-30", "2026-12-18"]);
    expect(paymentOptions("MX", "2026-12-20").map((period) => period.payBy)).toEqual(["2026-12-19", "2027-12-19"]);
  });

  it("pays Uruguay's halves of December to May and June to November by 30 June and 20 December", () => {
    expect(periodOf("UY", "june", 2026)).toEqual({ half: "june", year: 2026, from: "2025-12-01", to: "2026-05-31", payBy: "2026-06-30" });
    expect(periodOf("UY", "december", 2026)).toEqual({ half: "december", year: 2026, from: "2026-06-01", to: "2026-11-30", payBy: "2026-12-20" });
    expect(upcomingPeriod("UY", "2026-12-20")).toEqual(periodOf("UY", "december", 2026));
    expect(upcomingPeriod("UY", "2026-12-21")).toEqual(periodOf("UY", "june", 2027));
    expect(previousPeriod("UY", periodOf("UY", "june", 2027))).toEqual(periodOf("UY", "december", 2026));
    expect(paymentOptions("UY", "2026-12-09").map((period) => period.payBy)).toEqual(["2026-06-30", "2026-12-20"]);
  });
});

describe("argentinaAguinaldo", () => {
  const june = periodOf("AR", "june", 2026);
  const december = periodOf("AR", "december", 2026);

  it("is half the best salary for a whole half-year", () => {
    expect(argentinaAguinaldo({ period: december, bestSalary: 1500000, start: null, end: null })).toEqual({
      bestSalary: 1500000,
      share: 50,
      days: 184,
      periodDays: 184,
      amount: 750000,
    });
  });

  it("counts the days worked from the first day or up to the last one", () => {
    expect(argentinaAguinaldo({ period: june, bestSalary: 1000000, start: "2026-03-16", end: null })).toMatchObject({ days: 107, periodDays: 181, amount: 295580.11 });
    expect(argentinaAguinaldo({ period: december, bestSalary: 1200000, start: "2024-05-02", end: "2026-09-30" })).toMatchObject({ days: 92, amount: 300000 });
    expect(argentinaAguinaldo({ period: december, bestSalary: 900000, start: "2026-08-15", end: "2026-11-20" })).toMatchObject({ days: 98, amount: 239673.91 });
    expect(periodOf("AR", "june", 2028)).toMatchObject({ from: "2028-01-01", to: "2028-06-30" });
    expect(argentinaAguinaldo({ period: periodOf("AR", "june", 2028), bestSalary: 1000000, start: null, end: null })).toMatchObject({ periodDays: 182, amount: 500000 });
  });

  it("gives nothing when the dates fall outside the half-year", () => {
    expect(argentinaAguinaldo({ period: december, bestSalary: 1500000, start: "2027-01-10", end: null })).toMatchObject({ days: 0, amount: 0 });
    expect(argentinaAguinaldo({ period: december, bestSalary: 1500000, start: null, end: "2026-06-30" })).toMatchObject({ days: 0, amount: 0 });
  });
});

describe("mexicoAguinaldo", () => {
  const year2026 = periodOf("MX", "december", 2026);

  it("pays the days of a 30th of the monthly salary, free of income tax up to 30 UMA", () => {
    expect(mexicoAguinaldo({ period: year2026, monthly: 15000, days: 15, start: null })).toEqual({
      daily: 500,
      days: 15,
      worked: 365,
      yearDays: 365,
      amount: 7500,
      uma: 117.31,
      umaFrom: "2026-02-01",
      umaDays: 30,
      exemptLimit: 3519.3,
      minimumWage: null,
      exempt: 3519.3,
      taxable: 3980.7,
    });
    expect(mexicoAguinaldo({ period: year2026, monthly: 30000, days: 30, start: null })).toMatchObject({ daily: 1000, amount: 30000, taxable: 26480.7 });
    expect(mexicoAguinaldo({ period: year2026, monthly: 10000, days: 15, start: "2019-04-01" })).toMatchObject({ daily: 333.33, amount: 4999.95 });
  });

  it("leaves it all free of tax when it is below 30 UMA", () => {
    expect(mexicoAguinaldo({ period: year2026, monthly: 6000, days: 15, start: null })).toMatchObject({ amount: 3000, exempt: 3000, taxable: 0 });
  });

  it("leaves the legal 15 days free of tax on the general minimum wage, and only warns at the border zone's (LISR art. 93 I)", () => {
    expect(mexicoAguinaldo({ period: year2026, monthly: 9451.2, days: 15, start: null })).toMatchObject({ daily: 315.04, amount: 4725.6, minimumWage: "general", exempt: 4725.6, taxable: 0 });
    expect(mexicoAguinaldo({ period: year2026, monthly: 9451.2, days: 30, start: null })).toMatchObject({ amount: 9451.2, exempt: 4725.6, taxable: 4725.6 });
    expect(mexicoAguinaldo({ period: year2026, monthly: 12000, days: 15, start: null })).toMatchObject({ daily: 400, minimumWage: "border", exempt: 3519.3, taxable: 2480.7 });
    expect(mexicoAguinaldo({ period: year2026, monthly: 15000, days: 15, start: null })).toMatchObject({ minimumWage: null });
  });

  it("prorates it by the days from the first day to 31 December", () => {
    expect(mexicoAguinaldo({ period: year2026, monthly: 15000, days: 15, start: "2026-07-01" })).toMatchObject({
      worked: 184,
      amount: 3780.82,
      exempt: 3519.3,
      taxable: 261.52,
    });
    expect(mexicoAguinaldo({ period: periodOf("MX", "december", 2028), monthly: 15000, days: 15, start: "2028-03-01" })).toMatchObject({
      worked: 306,
      yearDays: 366,
      amount: 6270.49,
    });
    expect(mexicoAguinaldo({ period: year2026, monthly: 15000, days: 15, start: "2027-01-05" })).toMatchObject({ worked: 0, amount: 0, exempt: 0, taxable: 0 });
  });

  it("uses the UMA in force when it is due, or the latest one known", () => {
    expect(mexicoAguinaldo({ period: periodOf("MX", "december", 2025), monthly: 9000, days: 15, start: null })).toMatchObject({
      amount: 4500,
      uma: 113.14,
      umaFrom: "2025-02-01",
      exemptLimit: 3394.2,
      taxable: 1105.8,
    });
    expect(mexicoAguinaldo({ period: periodOf("MX", "december", 2027), monthly: 9000, days: 15, start: null })).toMatchObject({
      uma: 117.31,
      umaFrom: "2026-02-01",
      exemptLimit: 3519.3,
    });
  });
});

describe("uruguayAguinaldo", () => {
  const june = periodOf("UY", "june", 2026);
  const december = periodOf("UY", "december", 2026);
  const monthly = (salary: number): Pay => ({ kind: "monthly", salary, variable: 0 });
  const daily = (wage: number, daysPerWeek: number): Pay => ({ kind: "daily", wage, variable: 0, daysPerWeek });

  it("is a twelfth of what a monthly worker earns in the half-year", () => {
    expect(uruguayAguinaldo({ period: december, pay: monthly(45000), start: null, end: null, days: null })).toEqual({
      payKind: "monthly",
      from: "2026-06-01",
      to: "2026-11-30",
      worked: { months: 6, days: 0 },
      jornales: null,
      estimated: false,
      earned: 270000,
      divisor: 12,
      amount: 22500,
      payByYear: 2026,
    });
  });

  it("counts the months and days worked from the first day or up to the last one", () => {
    expect(uruguayAguinaldo({ period: december, pay: monthly(45000), start: "2026-08-15", end: null, days: null })).toMatchObject({
      worked: { months: 3, days: 17 },
      earned: 160500,
      amount: 13375,
    });
    expect(uruguayAguinaldo({ period: june, pay: monthly(60000), start: "2024-03-01", end: "2026-02-15", days: null })).toMatchObject({
      from: "2025-12-01",
      to: "2026-02-15",
      worked: { months: 2, days: 15 },
      earned: 150000,
      amount: 12500,
    });
  });

  it("pays a day worker's days worked, estimated from the days a week when left out", () => {
    expect(uruguayAguinaldo({ period: december, pay: daily(2000, 5), start: null, end: null, days: null })).toMatchObject({
      payKind: "daily",
      jornales: 129.6,
      estimated: true,
      earned: 259200,
      amount: 21600,
    });
    expect(uruguayAguinaldo({ period: december, pay: daily(2000, 5), start: "2026-08-15", end: null, days: null })).toMatchObject({
      jornales: 77.04,
      earned: 154080,
      amount: 12840,
    });
    expect(uruguayAguinaldo({ period: december, pay: daily(1500, 5), start: null, end: null, days: 130 })).toMatchObject({
      jornales: 130,
      estimated: false,
      earned: 195000,
      amount: 16250,
    });
  });

  it("gives nothing when the dates fall outside the half-year", () => {
    expect(uruguayAguinaldo({ period: december, pay: monthly(45000), start: "2026-12-05", end: null, days: null })).toMatchObject({ earned: 0, amount: 0 });
    expect(uruguayAguinaldo({ period: december, pay: daily(2000, 5), start: null, end: "2026-05-31", days: 40 })).toMatchObject({ jornales: 0, earned: 0, amount: 0 });
  });

  it("takes the pay day of the latest decree for a year that has none yet", () => {
    expect(periodOf("UY", "june", 2027)).toMatchObject({ from: "2026-12-01", to: "2027-05-31", payBy: "2027-06-30" });
    expect(uruguayAguinaldo({ period: periodOf("UY", "june", 2027), pay: monthly(45000), start: null, end: null, days: null })).toMatchObject({
      amount: 22500,
      payByYear: 2026,
    });
  });
});
