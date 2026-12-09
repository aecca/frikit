import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";
import { settle } from "./logic";

const [termination] = agentTools("pt");

function run(input: Record<string, unknown>) {
  return termination.run(input, new AbortController().signal);
}

const dismissal = { start: "2024-03-10", end: "2026-12-07", salary: 3000, fgtsBalance: 5000 };

describe("calculate_brazil_termination", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is one read-only tool that needs the start date and the salary", () => {
    expect(agentTools("pt").map((tool) => tool.name)).toEqual(["calculate_brazil_termination"]);
    expect(termination.readOnly).toBe(true);
    expect(termination.input).toMatchObject({
      type: "object",
      required: ["start", "salary"],
      properties: {
        reason: { enum: ["dismissal", "resignation", "agreement", "cause", "term"], default: "dismissal" },
        notice: { enum: ["paid", "worked"] },
      },
    });
  });

  it("pays notice, 13th salary, vacation and the 40 % fine on a dismissal", () => {
    expect(run(dismissal)).toEqual({
      start: "2024-03-10",
      end: "2026-12-07",
      service: { years: 2, months: 8, days: 28 },
      projectedEnd: "2027-01-12",
      salaryBalance: { days: 7, amount: 700 },
      noticePay: { days: 36, amount: 3600 },
      fullNoticeDays: 36,
      thirteenthSalary: [{ year: 2026, months: 12, amount: 3000 }],
      vacation: { months: 10, amount: 3333.33 },
      expiredVacation: { days: 0, doubledDays: 0, amount: 0 },
      fgtsFine: { rate: 40, amount: 2233.6, missingBalance: false },
      noticeDeduction: 0,
      total: 12866.93,
    });
  });

  it("ends today and leaves the fine out without the FGTS balance", () => {
    expect(run({ start: "2024-03-10", salary: 3000 })).toMatchObject({
      end: "2026-12-08",
      fgtsFine: { rate: 40, amount: 0, missingBalance: true },
    });
  });

  it("halves the notice and the fine on an agreement", () => {
    expect(run({ ...dismissal, reason: "agreement" })).toMatchObject({
      projectedEnd: "2026-12-25",
      noticePay: { days: 18, amount: 1800 },
      fgtsFine: { rate: 20, amount: 1088 },
      total: 9921.33,
    });
  });

  it("takes the notice as served on a resignation unless told otherwise", () => {
    const resignation = { start: "2025-06-02", end: "2026-08-14", salary: 2000, reason: "resignation" };
    expect(run(resignation)).toMatchObject({ noticeDeduction: 0, total: 2544.44 });
    expect(run({ ...resignation, notice: "paid" })).toMatchObject({ noticeDeduction: 2000, total: 544.44 });
  });

  it("pays only the balance and expired vacation on a dismissal for cause", () => {
    expect(run({ start: "2025-06-02", end: "2026-08-14", salary: 2000, reason: "cause", expiredVacationDays: 30 })).toMatchObject({
      thirteenthSalary: [],
      vacation: { amount: 0 },
      expiredVacation: { days: 30, amount: 2666.67 },
      total: 3600,
    });
    expect(run({ ...dismissal, reason: "cause", expiredVacationDays: 30, doubledVacationDays: 30 })).toMatchObject({
      expiredVacation: { doubledDays: 30, amount: 8000 },
    });
  });

  it("gives what the page shows for the same details", () => {
    const page = settle({
      start: "2019-02-18",
      end: "2026-12-07",
      salary: 4870.5,
      variable: 612.3,
      reason: "dismissal",
      notice: "paid",
      fgts: 28450.9,
      expiredDays: 10,
      doubleDays: 4,
    });
    expect(
      run({
        start: "2019-02-18",
        end: "2026-12-07",
        salary: 4870.5,
        variablePay: 612.3,
        fgtsBalance: 28450.9,
        expiredVacationDays: 10,
        doubledVacationDays: 4,
      }),
    ).toMatchObject({
      projectedEnd: page.projected,
      noticePay: { days: page.notice.days, amount: page.notice.amount },
      thirteenthSalary: page.thirteenth,
      vacation: page.vacations,
      fgtsFine: { amount: page.fine.amount },
      total: page.total,
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({ salary: 3000 })).toEqual({ error: "Send start as a real date written YYYY-MM-DD, like 2026-12-31." });
    expect(run({ start: "2026-06-01", end: "2026-05-31", salary: 3000 })).toEqual({
      error: "end comes before start: send the first day as start and the last day as end.",
    });
    expect(run({ start: "2024-03-10", salary: 3000, reason: "quit" })).toEqual({
      error: "Set reason to one of dismissal, resignation, agreement, cause, term, or leave it out.",
    });
    expect(run({ start: "2024-03-10", salary: 3000, notice: "served" })).toEqual({
      error: "Set notice to one of paid, worked, or leave it out.",
    });
    expect(run({ start: "2024-03-10", salary: 3000, fgtsBalance: "5000" })).toEqual({
      error: "Send fgtsBalance as a number from 0 to under 1,000,000,000, like 5000, or leave it out.",
    });
    expect(run({ start: "2024-03-10", salary: 3000, expiredVacationDays: 5, doubledVacationDays: 6 })).toEqual({
      error: "doubledVacationDays can't be more than expiredVacationDays: doubled days are part of the expired ones.",
    });
  });
});
