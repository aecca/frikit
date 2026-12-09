import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";
import { settle } from "./logic";

const [finiquito] = agentTools("es");

function run(input: Record<string, unknown>) {
  return finiquito.run(input, new AbortController().signal);
}

describe("calculate_mexico_finiquito", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is one read-only tool that needs the start date and the salary", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["calculate_mexico_finiquito"]);
    expect(finiquito.readOnly).toBe(true);
    expect(finiquito.input).toMatchObject({
      type: "object",
      required: ["start", "monthlySalary"],
      properties: { exit: { enum: ["resignation", "justified", "unjustified", "constructive"], default: "resignation" } },
    });
  });

  it("pays the aguinaldo, the vacation and its premium on a resignation", () => {
    expect(run({ start: "2024-03-15", end: "2026-12-07", monthlySalary: 15000 })).toEqual({
      start: "2024-03-15",
      end: "2026-12-07",
      service: { years: 2, days: 268 },
      dailyWage: 500,
      integratedDailyWage: 526.03,
      unpaidWages: { days: 0, amount: 0 },
      aguinaldo: { days: 341, amount: 7006.85 },
      vacation: { days: 11.75, amount: 5875 },
      unusedVacation: { days: 0, amount: 0 },
      vacationPremium: 1468.75,
      seniorityPremium: { amount: 0, dailyBase: 500, capped: false },
      threeMonthsPay: 0,
      twentyDaysPerYear: 0,
      total: 14350.6,
    });
  });

  it("ends today when no last day is given", () => {
    expect(run({ start: "2024-03-15", monthlySalary: 15000 })).toMatchObject({ end: "2026-12-08", aguinaldo: { days: 342 } });
  });

  it("adds the dismissal payments and caps the seniority premium at two minimum wages", () => {
    expect(run({ start: "2024-03-15", end: "2026-12-07", monthlySalary: 15000, exit: "unjustified" })).toMatchObject({
      seniorityPremium: { amount: 16405.48 },
      threeMonthsPay: 47342.7,
      twentyDaysPerYear: 0,
      total: 78098.78,
    });
    expect(run({ start: "2024-03-15", end: "2026-12-07", monthlySalary: 15000, exit: "constructive" })).toMatchObject({
      twentyDaysPerYear: 28765.91,
    });
    expect(run({ start: "2024-03-15", end: "2026-12-07", monthlySalary: 30000, exit: "justified" })).toMatchObject({
      seniorityPremium: { dailyBase: 630.08, capped: true },
    });
    expect(run({ start: "2024-03-15", end: "2026-12-07", monthlySalary: 30000, exit: "justified", borderZone: true })).toMatchObject({
      seniorityPremium: { dailyBase: 881.74 },
    });
  });

  it("leaves out December's aguinaldo once paid, and pays unused vacation and unpaid days", () => {
    expect(run({ start: "2024-03-15", end: "2026-12-07", monthlySalary: 15000, aguinaldoPaid: true })).toMatchObject({
      aguinaldo: { amount: 0 },
    });
    expect(
      run({ start: "2024-03-15", end: "2026-12-07", monthlySalary: 15000, unusedVacationDays: 14, unpaidDays: 5 }),
    ).toMatchObject({ unusedVacation: { days: 14, amount: 7000 }, unpaidWages: { days: 5, amount: 2500 }, vacationPremium: 3218.75 });
  });

  it("gives what the page shows for the same details", () => {
    const page = settle({
      start: "2019-07-01",
      end: "2027-02-12",
      monthly: 22350.75,
      exit: "unjustified",
      bonusDays: 30,
      vacationRate: 0.5,
      pendingDays: 6,
      unpaidDays: 3,
      border: true,
      bonusPaid: false,
    });
    const agent = run({
      start: "2019-07-01",
      end: "2027-02-12",
      monthlySalary: 22350.75,
      exit: "unjustified",
      aguinaldoDays: 30,
      vacationPremiumRate: 50,
      unusedVacationDays: 6,
      unpaidDays: 3,
      borderZone: true,
    });
    expect(agent).toMatchObject({
      integratedDailyWage: page.integrated,
      vacationPremium: page.vacationBonus,
      seniorityPremium: { amount: page.seniority.amount, dailyBase: page.seniority.base },
      threeMonthsPay: page.threeMonths,
      total: page.total,
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({ monthlySalary: 15000 })).toEqual({ error: "Send start as a real date written YYYY-MM-DD, like 2026-12-31." });
    expect(run({ start: "2024-03-15" })).toEqual({ error: "Send monthlySalary as a number from 0 to under 1,000,000,000, like 15000." });
    expect(run({ start: "2020-01-01", end: "2025-12-31", monthlySalary: 15000 })).toEqual({
      error: "Send end from 2026-01-01 to 2027-12-31, the exits this tool covers.",
    });
    expect(run({ start: "2026-06-01", end: "2026-05-31", monthlySalary: 15000 })).toEqual({
      error: "end comes before start: send the first day as start and the last day as end.",
    });
    expect(run({ start: "2024-03-15", monthlySalary: 15000, exit: "fired" })).toEqual({
      error: "Set exit to one of resignation, justified, unjustified, constructive, or leave it out.",
    });
    expect(run({ start: "2024-03-15", monthlySalary: 15000, vacationPremiumRate: 0.25 })).not.toHaveProperty("error");
    expect(run({ start: "2024-03-15", monthlySalary: 15000, vacationPremiumRate: 125 })).toEqual({
      error: "Send vacationPremiumRate in percent from 0 to 100, like 25, or leave it out.",
    });
    expect(run({ start: "2024-03-15", monthlySalary: 15000, aguinaldoDays: 400 })).toEqual({
      error: "Send aguinaldoDays from 0 to 365, like 15, or leave it out.",
    });
  });
});
