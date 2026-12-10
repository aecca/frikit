import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";
import { vacationPay } from "./logic";

const [tool] = agentTools("pt");

function run(input: Record<string, unknown>) {
  return tool.run(input, new AbortController().signal);
}

describe("calculate_brazil_vacation_pay", () => {
  it("is one read-only tool that needs the salary", () => {
    expect(agentTools("pt").map((entry) => entry.name)).toEqual(["calculate_brazil_vacation_pay"]);
    expect(tool.readOnly).toBe(true);
    expect(tool.input).toMatchObject({ type: "object", required: ["salary"], properties: { absences: { maximum: 32 } } });
    expect(tool.description).toContain("30 days up to 5, 24 days up to 14, 18 days up to 23, 12 days up to 32, and none past 32");
    expect(tool.description).toContain("January");
    expect(tool.description).toContain("2 days before");
  });

  it("pays vacation, sold days and the 13th advance", () => {
    expect(run({ salary: 8000, soldDays: 10, advanceThirteenth: true, start: "2027-01-04" })).toEqual({
      days: 30,
      restDays: 20,
      soldDays: 10,
      vacation: 5333.33,
      bonus: 1777.78,
      abono: 2666.67,
      abonoBonus: 888.89,
      thirteenthAdvance: 4000,
      inss: 797.07,
      irrf: 1072.08,
      total: 12797.52,
      start: "2027-01-04",
      end: "2027-01-23",
      payBy: "2027-01-02",
    });
  });

  it("gives what the page shows for the same details", () => {
    const page = vacationPay({ salary: 4870.5, variable: 612.3, absences: 8, soldDays: 6, advance: false, dependents: 1, start: null });
    expect(run({ salary: 4870.5, variablePay: 612.3, absences: 8, soldDays: 6, dependents: 1 })).toEqual({
      days: page.days,
      restDays: page.restDays,
      soldDays: page.soldDays,
      vacation: page.vacation,
      bonus: page.bonus,
      abono: page.abono,
      abonoBonus: page.abonoBonus,
      thirteenthAdvance: page.advance,
      inss: page.inss,
      irrf: page.irrf,
      total: page.total,
      start: null,
      end: null,
      payBy: null,
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({})).toEqual({ error: "Send salary as a number from 0 to under 1,000,000,000, like 3000." });
    expect(run({ salary: 3000, absences: 40 })).toEqual({ error: "More than 32 unjustified absences earn no vacation for the period." });
    expect(run({ salary: 3000, absences: 10, soldDays: 9 })).toEqual({ error: "soldDays can be at most 8, a third of the 24 vacation days." });
    expect(run({ salary: 3000, advanceThirteenth: "yes" })).toEqual({ error: "Set advanceThirteenth to true or false, or leave it out." });
    expect(run({ salary: 3000, start: "2027-02-30" })).toEqual({ error: "Send start as a real date written YYYY-MM-DD, like 2026-12-31, or leave it out." });
  });
});
