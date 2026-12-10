import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";
import { settle } from "./logic";

const [settlement] = agentTools("es");

function run(input: Record<string, unknown>) {
  return settlement.run(input, new AbortController().signal);
}

describe("calculate_colombia_settlement", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is one read-only tool that needs the start date and the salary", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["calculate_colombia_settlement"]);
    expect(settlement.readOnly).toBe(true);
    expect(settlement.input).toMatchObject({
      type: "object",
      required: ["start", "salary"],
      properties: { contract: { enum: ["indefinite", "fixed"], default: "indefinite" } },
    });
    expect(settlement.description).toContain("30 days for the first year and 20 for each later year");
  });

  it("pays cesantías, interest, premium and vacation on a resignation", () => {
    expect(run({ start: "2024-03-01", end: "2026-11-30", salary: 1750905, vacationDaysTaken: 30 })).toEqual({
      start: "2024-03-01",
      end: "2026-11-30",
      serviceDays: 990,
      minimumWage: 1750905,
      transportAllowance: 249095,
      benefitsBase: 2000000,
      severancePay: { days: 330, amount: 1833333 },
      severanceInterest: 201667,
      servicePremium: { days: 150, amount: 833333, paid: false },
      vacation: { days: 11.25, amount: 656589 },
      unpaidWages: { days: 0, amount: 0, transportAllowance: 0 },
      dismissalPay: { days: 0, amount: 0 },
      total: 3524922,
    });
  });

  it("ends today when no last day is given", () => {
    expect(run({ start: "2026-01-02", salary: 3000000 })).toMatchObject({ end: "2026-12-08", severancePay: { days: 337 } });
  });

  it("adds the dismissal pay of article 64", () => {
    expect(run({ start: "2023-06-16", end: "2026-12-15", salary: 4000000, dismissed: true })).toMatchObject({
      transportAllowance: 0,
      dismissalPay: { days: 80, amount: 10666667 },
    });
    expect(run({ start: "2026-02-01", end: "2026-08-15", salary: 3000000, dismissed: true, contract: "fixed", agreedEnd: "2027-01-31" })).toMatchObject({
      dismissalPay: { days: 165, amount: 16500000 },
    });
    expect(run({ start: "2026-02-01", end: "2026-08-15", salary: 3000000, contract: "fixed", agreedEnd: "2027-01-31" })).toMatchObject({
      dismissalPay: { days: 0, amount: 0 },
    });
  });

  it("leaves out a premium already paid", () => {
    expect(run({ start: "2024-03-01", end: "2026-12-15", salary: 1750905, premiumPaid: true })).toMatchObject({
      servicePremium: { days: 0, amount: 0, paid: true },
    });
  });

  it("gives what the page shows for the same details", () => {
    const page = settle({
      start: "2021-09-13",
      end: "2026-06-12",
      salary: 2450000,
      dismissed: true,
      contract: "indefinite",
      agreedEnd: null,
      unpaidDays: 12,
      vacationTaken: 45,
      premiumPaid: false,
    });
    const agent = run({ start: "2021-09-13", end: "2026-06-12", salary: 2450000, dismissed: true, unpaidDays: 12, vacationDaysTaken: 45 });
    expect(agent).toMatchObject({
      severancePay: page.severance,
      severanceInterest: page.interest,
      servicePremium: { amount: page.premium.amount },
      vacation: page.vacations,
      dismissalPay: page.dismissal,
      total: page.total,
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({ salary: 3000000 })).toEqual({ error: "Send start as a real date written YYYY-MM-DD, like 2026-12-31." });
    expect(run({ start: "2024-03-01" })).toEqual({ error: "Send salary as a number from 0 to under 1,000,000,000, like 3000000." });
    expect(run({ start: "2020-01-01", end: "2025-12-31", salary: 3000000 })).toEqual({
      error: "Send end from 2026-01-01 to 2027-12-31, the exits this tool covers.",
    });
    expect(run({ start: "2026-06-01", end: "2026-05-31", salary: 3000000 })).toEqual({
      error: "end comes before start: send the first day as start and the last day as end.",
    });
    expect(run({ start: "2026-02-01", end: "2026-08-15", salary: 3000000, dismissed: true, contract: "fixed" })).toEqual({
      error: "Send agreedEnd, the day the fixed-term contract was due to end, YYYY-MM-DD.",
    });
    expect(run({ start: "2026-02-01", end: "2026-08-15", salary: 3000000, dismissed: true, contract: "fixed", agreedEnd: "2026-08-01" })).toEqual({
      error: "agreedEnd comes before end: send the day the contract was due to end, on or after the last day.",
    });
    expect(run({ start: "2024-03-01", salary: 3000000, contract: "forever" })).toEqual({
      error: "Set contract to one of indefinite, fixed, or leave it out.",
    });
  });
});
