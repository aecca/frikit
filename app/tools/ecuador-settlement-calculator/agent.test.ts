import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";
import { settle } from "./logic";

const [settlement] = agentTools("es");

function run(input: Record<string, unknown>) {
  return settlement.run(input, new AbortController().signal);
}

const resignation = { start: "2022-03-01", end: "2026-06-15", salary: 1000 };

describe("calculate_ecuador_settlement", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 9, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is one read-only tool that needs the start date and the salary", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["calculate_ecuador_settlement"]);
    expect(settlement.readOnly).toBe(true);
    expect(settlement.input).toMatchObject({
      type: "object",
      required: ["start", "salary"],
      properties: {
        reason: { enum: ["resignation", "agreement", "dismissal", "term", "cause", "abandonment"], default: "resignation" },
        region: { enum: ["sierra", "costa"], default: "sierra" },
        bonusPayment: { enum: ["accumulated", "monthly"], default: "monthly" },
      },
    });
  });

  it("settles a resignation with notice and bonuses paid monthly", () => {
    expect(run(resignation)).toEqual({
      start: "2022-03-01",
      end: "2026-06-15",
      service: { years: 4, months: 3, days: 15 },
      monthlyPay: 1000,
      unpaidSalary: { days: 15, amount: 500 },
      thirteenth: { amount: 41.67, months: null, days: null },
      fourteenth: { amount: 20.08, months: null, days: null, basicWage: 482 },
      previousBonus: null,
      vacation: { daysPerYear: 15, months: 3, days: 15, amount: 145.83 },
      unusedVacation: { days: 0, amount: 0 },
      reserveFund: { days: 15, amount: 41.65 },
      unpaidReserveFund: { months: 0, amount: 0 },
      desahucioBonus: 1072.92,
      severance: { months: 0, amount: 0 },
      noNoticeDeduction: 0,
      total: 1822.15,
    });
  });

  it("ends today and reports the one-sum 13th still owed in December", () => {
    expect(run({ start: "2024-03-10", salary: 900, bonusPayment: "accumulated" })).toMatchObject({
      end: "2026-12-09",
      thirteenth: { amount: 22.5, months: 0, days: 9 },
      previousBonus: { bonus: "thirteenth", year: 2026, amount: 900, paid: false },
    });
    expect(run({ start: "2024-03-10", salary: 900, bonusPayment: "accumulated", alreadyPaid: true })).toMatchObject({
      previousBonus: { paid: true },
    });
  });

  it("gives what the page shows for the same details", () => {
    const input = {
      start: "2019-02-18",
      end: "2026-12-07",
      salary: 1200,
      variable: 150,
      reason: "dismissal" as const,
      region: "costa" as const,
      mode: "accumulated" as const,
      unusedDays: 10,
      unpaidFundMonths: 2,
      paid: false,
    };
    const page = settle(input);
    expect(
      run({
        start: "2019-02-18",
        end: "2026-12-07",
        salary: 1200,
        variablePay: 150,
        reason: "dismissal",
        region: "costa",
        bonusPayment: "accumulated",
        unusedVacationDays: 10,
        unpaidReserveFundMonths: 2,
      }),
    ).toMatchObject({ desahucioBonus: page.desahucio, severance: page.severance, vacation: { amount: page.vacations.amount }, total: page.total });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({ salary: 1000 })).toEqual({ error: "Send start as a real date written YYYY-MM-DD, like 2026-12-31." });
    expect(run({ ...resignation, end: "2024-12-31", start: "2024-01-01" })).toEqual({
      error: "Send end from 2025-01-01 to 2027-12-31, the years this tool covers.",
    });
    expect(run({ ...resignation, start: "2026-06-16" })).toEqual({ error: "end comes before start: send the first day as start and the last day as end." });
    expect(run({ ...resignation, reason: "quit" })).toEqual({
      error: "Set reason to one of resignation, agreement, dismissal, term, cause, abandonment, or leave it out.",
    });
    expect(run({ ...resignation, unpaidReserveFundMonths: 1.5 })).toEqual({
      error: "Send unpaidReserveFundMonths as a whole number from 0 to 600, or leave it out.",
    });
  });
});
