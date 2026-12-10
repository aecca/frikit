import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";
import { thirteenth } from "./logic";

const [tool] = agentTools("pt");

function run(input: Record<string, unknown>) {
  return tool.run(input, new AbortController().signal);
}

describe("calculate_brazil_13th_salary", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is one read-only tool that needs the salary", () => {
    expect(agentTools("pt").map((entry) => entry.name)).toEqual(["calculate_brazil_13th_salary"]);
    expect(tool.readOnly).toBe(true);
    expect(tool.input).toMatchObject({ type: "object", required: ["salary"] });
    expect(tool.description).toContain("15 or more days");
    expect(tool.description).toContain("November 30");
    expect(tool.description).toContain("December 20");
    expect(tool.description).toContain("R$ 189.59");
  });

  it("pays this year's 13th salary in two installments", () => {
    expect(run({ salary: 6000 })).toEqual({
      year: 2026,
      months: 12,
      gross: 6000,
      firstInstallment: { months: 12, amount: 3000, payBy: "2026-11-30" },
      secondInstallment: { amount: 1973.39, payBy: "2026-12-20" },
      inss: 641.51,
      irrf: 385.1,
      net: 4973.39,
    });
  });

  it("gives what the page shows for the same details", () => {
    const page = thirteenth({ year: 2026, start: "2026-04-20", salary: 4870.5, variable: 612.3, dependents: 2 });
    expect(run({ salary: 4870.5, variablePay: 612.3, start: "2026-04-20", dependents: 2 })).toEqual({
      year: page.year,
      months: page.months,
      gross: page.gross,
      firstInstallment: page.first,
      secondInstallment: page.second,
      inss: page.inss,
      irrf: page.irrf,
      net: page.net,
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({})).toEqual({ error: "Send salary as a number from 0 to under 1,000,000,000, like 3000." });
    expect(run({ salary: 3000, start: "2027-01-10" })).toEqual({
      error: "start is after 2026: send a first day up to 2026-12-31, or leave it out for a whole year.",
    });
    expect(run({ salary: 3000, start: "10/01/2026" })).toEqual({ error: "Send start as a real date written YYYY-MM-DD, like 2026-12-31, or leave it out." });
    expect(run({ salary: 3000, dependents: 1.5 })).toEqual({ error: "Send dependents as a whole number from 0 to 99, or leave it out." });
  });
});
