import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";
import { settle } from "./logic";

const [settlement] = agentTools("es");

function run(input: Record<string, unknown>) {
  return settlement.run(input, new AbortController().signal);
}

describe("calculate_peru_settlement", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is one read-only tool that needs the start date and the salary", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["calculate_peru_settlement"]);
    expect(settlement.readOnly).toBe(true);
    expect(settlement.input).toMatchObject({
      type: "object",
      required: ["start", "salary"],
      properties: { reason: { enum: ["resignation", "dismissal"], default: "resignation" } },
    });
  });

  it("adds the prorated CTS, gratificación and vacation on a resignation", () => {
    expect(run({ start: "2025-01-01", end: "2026-11-20", salary: 2000 })).toEqual({
      start: "2025-01-01",
      end: "2026-11-20",
      service: { years: 1, months: 10, days: 20 },
      eligible: true,
      probation: false,
      familyAllowanceAmount: 0,
      computablePay: 2000,
      cts: { amount: 111.11, months: 0, days: 20, gratificationSixth: 0 },
      previousCts: null,
      gratification: { amount: 1333.33, months: 4, bonus: 120 },
      julyGratification: null,
      vacation: { amount: 1777.78, months: 10, days: 20 },
      unusedVacation: { days: 0, amount: 0 },
      expiredVacation: { days: 0, amount: 0 },
      severance: 0,
      bonusRate: 9,
      pendingPayment: null,
      total: 3342.22,
    });
  });

  it("ends today when no last day is given, and asks about the payment due", () => {
    expect(run({ start: "2025-01-01", salary: 2000 })).toMatchObject({ end: "2026-12-08", pendingPayment: "december" });
    expect(run({ start: "2025-01-01", end: "2026-12-07", salary: 2000 })).toMatchObject({
      gratification: { amount: 1666.67, months: 5, bonus: 150 },
      total: 3894.45,
    });
    expect(run({ start: "2025-01-01", end: "2026-12-07", salary: 2000, alreadyPaid: true })).toMatchObject({
      gratification: { amount: 0 },
      cts: { gratificationSixth: 333.33 },
      total: 2112.03,
    });
  });

  it("owes the July gratificación or the CTS deposit due right after the last day", () => {
    expect(run({ start: "2025-01-01", end: "2026-07-10", salary: 2000 })).toMatchObject({
      pendingPayment: "july",
      julyGratification: { amount: 2000, bonus: 180 },
      total: 3624.45,
    });
    expect(run({ start: "2025-01-01", end: "2026-05-10", salary: 2000 })).toMatchObject({
      pendingPayment: "may",
      previousCts: { deposit: "may", year: 2026, payBy: "2026-05-15", amount: 1166.67 },
      total: 3397.79,
    });
    expect(run({ start: "2025-01-01", end: "2026-05-10", salary: 2000, alreadyPaid: true })).toMatchObject({ previousCts: null });
  });

  it("adds severance for an unfair dismissal, with the months left on a fixed-term contract", () => {
    expect(run({ start: "2025-01-01", end: "2026-11-20", salary: 2000, reason: "dismissal" })).toMatchObject({ severance: 5666.67, total: 9008.89 });
    expect(
      run({ start: "2026-01-01", end: "2026-06-15", salary: 2000, reason: "dismissal", contractEnd: "2026-12-31" }),
    ).toMatchObject({ severance: 19600 });
    expect(run({ start: "2026-10-01", end: "2026-11-20", salary: 2000, reason: "dismissal" })).toMatchObject({ probation: true, severance: 0 });
  });

  it("pays unused and expired vacation days and owes nothing else before a month", () => {
    expect(
      run({ start: "2025-01-01", end: "2026-11-20", salary: 2000, unusedVacationDays: 30, expiredVacationDays: 15 }),
    ).toMatchObject({ unusedVacation: { days: 30, amount: 2000 }, expiredVacation: { days: 15, amount: 1000 } });
    expect(run({ start: "2026-11-01", end: "2026-11-20", salary: 2000 })).toMatchObject({ eligible: false, total: 0 });
  });

  it("gives what the page shows for the same details", () => {
    const page = settle({
      start: "2023-03-15",
      end: "2026-11-20",
      salary: 1500,
      family: true,
      variable: 0,
      regime: "small",
      health: "eps",
      reason: "dismissal",
      contractEnd: null,
      pendingDays: 12,
      expiredDays: 4,
      paid: false,
    });
    expect(
      run({
        start: "2023-03-15",
        end: "2026-11-20",
        salary: 1500,
        familyAllowance: true,
        regime: "small",
        health: "eps",
        reason: "dismissal",
        unusedVacationDays: 12,
        expiredVacationDays: 4,
      }),
    ).toMatchObject({
      familyAllowanceAmount: 123,
      computablePay: page.computable,
      cts: { amount: page.cts.amount },
      gratification: page.gratification,
      vacation: { amount: page.vacations.amount },
      severance: page.severance,
      bonusRate: 6.75,
      total: page.total,
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({ salary: 2000 })).toEqual({ error: "Send start as a real date written YYYY-MM-DD, like 2026-12-31." });
    expect(run({ start: "2026-05-01", end: "2026-04-30", salary: 2000 })).toEqual({
      error: "end comes before start: send the first day as start and the last day as end.",
    });
    expect(run({ start: "2020-05-01", end: "2022-12-31", salary: 2000 })).toEqual({
      error: "Send end from 2023-01-01 to 2027-12-31, the years this tool covers.",
    });
    expect(run({ start: "2025-01-01", salary: 2000, reason: "fired" })).toEqual({
      error: "Set reason to one of resignation, dismissal, or leave it out.",
    });
    expect(run({ start: "2025-01-01", salary: 2000, unusedVacationDays: 2.5 })).toEqual({
      error: "Send unusedVacationDays as a whole number of days, 0 or more, or leave it out.",
    });
    expect(run({ start: "2025-01-01", salary: 2000, unusedVacationDays: 3, expiredVacationDays: 5 })).toEqual({
      error: "expiredVacationDays can't be more than unusedVacationDays: expired days are part of the unused ones.",
    });
  });
});
