import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";
import { argentinaAguinaldo, mexicoAguinaldo, periodOf } from "./logic";

const [aguinaldo] = agentTools("es");

function run(input: Record<string, unknown>) {
  return aguinaldo.run(input, new AbortController().signal);
}

describe("calculate_aguinaldo", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is one read-only tool that needs the country", () => {
    const tools = agentTools("es");
    expect(tools.map((tool) => tool.name)).toEqual(["calculate_aguinaldo"]);
    expect(tools[0].readOnly).toBe(true);
    expect(tools[0].description).toContain("Payments from 2025 to 2027, in Uruguay from 2026.");
    expect(tools[0].description).toContain("December 1 to May 31, paid by June 30; June 1 to November 30, paid by December 20");
    expect(tools[0].input).toMatchObject({
      type: "object",
      required: ["country"],
      properties: {
        country: { enum: ["AR", "MX", "UY"] },
        payment: { enum: ["june", "december"] },
        year: { minimum: 2025, maximum: 2027 },
        payKind: { enum: ["monthly", "daily"], default: "monthly" },
        daysPerWeek: { minimum: 1, maximum: 7, default: 5 },
        aguinaldoDays: { minimum: 15, default: 15 },
      },
    });
  });

  it("works out Argentina's next half-year when none is given", () => {
    expect(run({ country: "AR", salary: 1500000 })).toEqual({
      country: "AR",
      payment: "december",
      year: 2026,
      periodStart: "2026-07-01",
      periodEnd: "2026-12-31",
      payBy: "2026-12-18",
      amount: 750000,
      argentina: { bestSalary: 1500000, share: 50, days: 184, periodDays: 184 },
    });
  });

  it("prorates the half-year asked by the start or the last day", () => {
    const june = periodOf("AR", "june", 2026);
    expect(run({ country: "AR", payment: "june", year: 2026, salary: 1000000, start: "2026-03-16" })).toMatchObject({
      payBy: "2026-06-30",
      amount: argentinaAguinaldo({ period: june, bestSalary: 1000000, start: "2026-03-16", end: null }).amount,
      argentina: { days: 107, periodDays: 181 },
    });
    expect(run({ country: "AR", payment: "june", year: 2026, salary: 1000000, end: "2026-01-31" })).toMatchObject({
      amount: 85635.36,
      argentina: { days: 31 },
    });
  });

  it("works out Mexico's aguinaldo with the part free of income tax", () => {
    expect(run({ country: "MX", salary: 15000 })).toEqual({
      country: "MX",
      payment: "december",
      year: 2026,
      periodStart: "2026-01-01",
      periodEnd: "2026-12-31",
      payBy: "2026-12-19",
      amount: 7500,
      mexico: {
        dailyWage: 500,
        aguinaldoDays: 15,
        days: 365,
        yearDays: 365,
        uma: 117.31,
        umaFrom: "2026-02-01",
        exemptLimit: 3519.3,
        minimumWage: null,
        exempt: 3519.3,
        taxable: 3980.7,
      },
    });
  });

  it("takes more aguinaldo days, a start date and last year's UMA in Mexico", () => {
    const year = periodOf("MX", "december", 2025);
    expect(run({ country: "MX", payment: "december", year: 2025, salary: 9000, aguinaldoDays: 20, start: "2025-10-01" })).toMatchObject({
      year: 2025,
      amount: mexicoAguinaldo({ period: year, monthly: 9000, days: 20, start: "2025-10-01" }).amount,
      mexico: { aguinaldoDays: 20, days: 92, uma: 113.14, exemptLimit: 3394.2 },
    });
  });

  it("works out Uruguay's next half-year for a monthly salary", () => {
    expect(run({ country: "UY", salary: 45000 })).toEqual({
      country: "UY",
      payment: "december",
      year: 2026,
      periodStart: "2026-06-01",
      periodEnd: "2026-11-30",
      payBy: "2026-12-20",
      amount: 22500,
      uruguay: { payKind: "monthly", worked: { months: 6, days: 0 }, workedDays: null, workedDaysEstimated: false, earned: 270000, divisor: 12 },
    });
    expect(run({ country: "UY", salary: 45000, start: "2026-08-15" })).toMatchObject({
      amount: 13375,
      uruguay: { worked: { months: 3, days: 17 }, earned: 160500 },
    });
  });

  it("pays a Uruguayan day worker's days worked, or estimates them", () => {
    expect(run({ country: "UY", payKind: "daily", dailyWage: 2000 })).toMatchObject({
      amount: 21600,
      uruguay: { payKind: "daily", workedDays: 129.6, workedDaysEstimated: true, earned: 259200 },
    });
    expect(run({ country: "UY", payment: "june", year: 2026, payKind: "daily", dailyWage: 1500, workedDays: 100, end: "2026-04-30" })).toMatchObject({
      payBy: "2026-06-30",
      amount: 12500,
      uruguay: { worked: { months: 5, days: 0 }, workedDays: 100, workedDaysEstimated: false, earned: 150000 },
    });
  });

  it("explains a wrong input", () => {
    expect(run({ country: "PE", salary: 1000 })).toEqual({ error: "Set country to one of AR, MX, UY." });
    expect(run({ country: "AR" })).toEqual({ error: "Send salary as a number from 0 to under 1,000,000,000, like 1500000." });
    expect(run({ country: "AR", salary: 1000, payment: "june" })).toEqual({
      error: "Send payment and year together, like december and 2026, or leave both out for the next payment.",
    });
    expect(run({ country: "AR", salary: 1000, payment: "december", year: 2020 })).toEqual({ error: "Send year as a whole number from 2025 to 2027." });
    expect(run({ country: "AR", salary: 1000, start: "2026-10-01", end: "2026-09-01" })).toEqual({
      error: "end comes before start: send the first day as start and the last day as end.",
    });
    expect(run({ country: "MX", salary: 15000, payment: "june", year: 2026 })).toEqual({
      error: "Mexico pays the aguinaldo once a year, in December: send only year, or leave it out for the next one.",
    });
    expect(run({ country: "MX", salary: 15000, aguinaldoDays: 10 })).toEqual({ error: "Send aguinaldoDays of at least 15, the legal minimum, or leave it out." });
    expect(run({ country: "MX", salary: 15000, end: "2026-10-31" })).toEqual({
      error: "Send end only for Argentina or Uruguay: in Mexico this works out the aguinaldo of a job that goes on; for one that ended, it is part of the finiquito.",
    });
    expect(run({ country: "UY" })).toEqual({ error: "Send salary as a number from 0 to under 1,000,000,000, like 50000." });
    expect(run({ country: "UY", payKind: "daily", salary: 50000 })).toEqual({ error: "Send dailyWage as a number from 0 to under 1,000,000,000, like 2000." });
    expect(run({ country: "UY", payKind: "daily", dailyWage: 2000, daysPerWeek: 8 })).toEqual({ error: "Send daysPerWeek as a whole number from 1 to 7, or leave it out." });
    expect(run({ country: "UY", salary: 45000, payment: "december", year: 2025 })).toEqual({ error: "Send year as a whole number from 2026 to 2027." });
  });
});
