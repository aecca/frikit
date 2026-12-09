import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";
import { calculateGratification, fullMonths, semesterOf } from "./logic";

const [gratification] = agentTools("es");

function run(input: Record<string, unknown>) {
  return gratification.run(input, new AbortController().signal);
}

describe("calculate_peru_gratification", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is one read-only tool that needs the salary", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["calculate_peru_gratification"]);
    expect(gratification.readOnly).toBe(true);
    expect(gratification.input).toMatchObject({
      type: "object",
      required: ["salary"],
      properties: { payment: { enum: ["july", "december"] }, health: { enum: ["essalud", "eps"], default: "essalud" } },
    });
  });

  it("adds the family allowance and the 9 % bonus", () => {
    expect(run({ payment: "july", year: 2026, salary: 2000, familyAllowance: true })).toEqual({
      payment: "july",
      year: 2026,
      semesterStart: "2026-01-01",
      semesterEnd: "2026-06-30",
      payBy: "2026-07-15",
      months: 6,
      familyAllowanceAmount: 113,
      computablePay: 2113,
      gratification: 2113,
      bonusRate: 9,
      bonus: 190.17,
      total: 2303.17,
    });
  });

  it("takes the next payment not yet due when none is given", () => {
    expect(run({ salary: 2000, familyAllowance: true })).toMatchObject({
      payment: "december",
      year: 2026,
      payBy: "2026-12-15",
      familyAllowanceAmount: 123,
      total: 2314.07,
    });
  });

  it("counts full months from the start date, halves it in a small business and uses 6.75 % with an EPS", () => {
    expect(
      run({ payment: "july", year: 2026, salary: 1500, variablePay: 300, start: "2026-02-15", regime: "small", health: "eps" }),
    ).toMatchObject({ months: 4, computablePay: 1800, gratification: 600, bonusRate: 6.75, bonus: 40.5, total: 640.5 });
  });

  it("gives nothing without a full month or in a micro business", () => {
    expect(run({ payment: "december", year: 2026, salary: 2000, start: "2026-12-02" })).toMatchObject({ months: 0, total: 0 });
    expect(run({ payment: "july", year: 2026, salary: 3000, regime: "micro" })).toMatchObject({ months: 6, total: 0 });
  });

  it("gives what the page shows for the same details", () => {
    const semester = semesterOf("december", 2025);
    const page = calculateGratification({
      semester,
      salary: 2780.4,
      family: true,
      variable: 515.25,
      months: fullMonths("2025-08-01", semester),
      regime: "general",
      health: "eps",
    });
    expect(
      run({ payment: "december", year: 2025, salary: 2780.4, familyAllowance: true, variablePay: 515.25, start: "2025-08-01", health: "eps" }),
    ).toMatchObject({ months: page.months, computablePay: page.computable, gratification: page.gratification, bonus: page.bonus, total: page.total });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({ salary: -5 })).toEqual({ error: "Send salary as a number from 0 to under 1,000,000,000, like 2500." });
    expect(run({ salary: 2000, year: 2026 })).toEqual({
      error: "Send payment and year together, like december and 2026, or leave both out for the next payment.",
    });
    expect(run({ salary: 2000, payment: "july", year: 2030 })).toEqual({ error: "Send year as a whole number from 2023 to 2027." });
    expect(run({ salary: 2000, health: "sis" })).toEqual({ error: "Set health to one of essalud, eps, or leave it out." });
    expect(run({ salary: 2000, familyAllowance: "yes" })).toEqual({ error: "Set familyAllowance to true or false, or leave it out." });
    expect(run({ salary: 2000, variablePay: "300" })).toEqual({
      error: "Send variablePay as a number from 0 to under 1,000,000,000, like 300, or leave it out.",
    });
  });
});
