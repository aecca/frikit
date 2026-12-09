import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";
import { calculateCts, periodGratification, periodOf, timeWorked } from "./logic";

const [cts] = agentTools("es");

function run(input: Record<string, unknown>) {
  return cts.run(input, new AbortController().signal);
}

describe("calculate_peru_cts", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is one read-only tool that needs the salary", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["calculate_peru_cts"]);
    expect(cts.readOnly).toBe(true);
    expect(cts.input).toMatchObject({
      type: "object",
      required: ["salary"],
      properties: {
        deposit: { enum: ["may", "november"] },
        year: { minimum: 2023, maximum: 2027 },
        regime: { enum: ["general", "small", "micro"], default: "general" },
      },
    });
  });

  it("works out a deposit with the gratificación the page fills in", () => {
    expect(run({ deposit: "may", year: 2026, salary: 2000, familyAllowance: true })).toEqual({
      deposit: "may",
      year: 2026,
      periodStart: "2025-11-01",
      periodEnd: "2026-04-30",
      payBy: "2026-05-15",
      months: 6,
      days: 0,
      owed: true,
      gratification: 2113,
      gratificationSixth: 352.17,
      familyAllowanceAmount: 113,
      computablePay: 2465.17,
      forMonths: 1232.59,
      forDays: 0,
      total: 1232.59,
    });
  });

  it("takes the next deposit not yet due when none is given", () => {
    expect(run({ salary: 2000 })).toMatchObject({
      deposit: "may",
      year: 2027,
      periodStart: "2026-11-01",
      periodEnd: "2027-04-30",
      payBy: "2027-05-17",
      gratification: 2000,
      total: 1166.67,
    });
  });

  it("counts the days of the first month and halves it in a small business", () => {
    expect(run({ deposit: "november", year: 2026, salary: 1800, start: "2026-06-15", regime: "small", gratification: 600 })).toMatchObject({
      months: 4,
      days: 16,
      gratificationSixth: 100,
      computablePay: 1900,
      forMonths: 316.67,
      forDays: 42.22,
      total: 358.89,
    });
  });

  it("owes nothing before a full month or in a micro business", () => {
    expect(run({ deposit: "november", year: 2026, salary: 2000, start: "2026-10-20" })).toMatchObject({ months: 0, days: 12, owed: false, total: 0 });
    expect(run({ deposit: "november", year: 2026, salary: 2000, regime: "micro" })).toMatchObject({ owed: true, total: 0 });
  });

  it("gives what the page shows for the same details", () => {
    const period = periodOf("november", 2026);
    const pay = { salary: 3150.5, family: true, variable: 420, start: "2026-03-10", regime: "small" as const };
    const worked = timeWorked(pay.start, period);
    const gratification = periodGratification(period, pay);
    const page = calculateCts({ period, ...pay, gratification, months: worked.months, days: worked.days });
    expect(
      run({ deposit: "november", year: 2026, salary: 3150.5, familyAllowance: true, variablePay: 420, start: "2026-03-10", regime: "small" }),
    ).toMatchObject({
      gratification,
      gratificationSixth: page.sixth,
      computablePay: page.computable,
      forMonths: page.byMonths,
      forDays: page.byDays,
      total: page.total,
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({})).toEqual({ error: "Send salary as a number from 0 to under 1,000,000,000, like 2500." });
    expect(run({ salary: "2000" })).toHaveProperty("error");
    expect(run({ salary: 2000, deposit: "may" })).toEqual({
      error: "Send deposit and year together, like november and 2026, or leave both out for the next deposit.",
    });
    expect(run({ salary: 2000, deposit: "may", year: 2022 })).toEqual({ error: "Send year as a whole number from 2023 to 2027." });
    expect(run({ salary: 2000, deposit: "june", year: 2026 })).toEqual({ error: "Set deposit to one of may, november." });
    expect(run({ salary: 2000, regime: "large" })).toEqual({ error: "Set regime to one of general, small, micro, or leave it out." });
    expect(run({ salary: 2000, start: "2026-02-30" })).toEqual({
      error: "Send start as a real date written YYYY-MM-DD, like 2026-12-31, or leave it out.",
    });
    expect(run({ salary: 2000, gratification: -1 })).toEqual({
      error: "Send gratification as a number from 0 to under 1,000,000,000, like 2113, or leave it out.",
    });
  });
});
