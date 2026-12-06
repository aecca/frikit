import { describe, expect, it } from "vitest";
import es from "~/i18n/es";
import { agentTools } from "./agent";

const [calculate] = agentTools("es", es);
const signal = new AbortController().signal;

describe("calculate_loan", () => {
  it("is one read-only tool", () => {
    expect(agentTools("es", es).map((tool) => tool.name)).toEqual(["calculate_loan"]);
    expect(calculate.readOnly).toBe(true);
    expect(calculate.input).toMatchObject({ required: ["amount", "rate", "rate_type", "months"] });
  });

  it("returns the payment, rates and totals", () => {
    const result = calculate.run({ amount: 10_000, rate: 12, rate_type: "nominal_annual", months: 12 }, signal);
    expect(result).toMatchObject({
      monthly_payment: 888.49,
      monthly_rate: 1,
      effective_annual_rate: 12.68250301,
      total_fees: 0,
      summary: expect.stringMatching(/^12 cuotas de 888\.49\. Intereses: 661\.8\d\. Total a pagar: 10,661\.8\d\.$/),
    });
    expect(result).not.toHaveProperty("schedule");
  });

  it("converts a TEA and adds monthly fees", () => {
    expect(
      calculate.run({ amount: 10_000, rate: 12, rate_type: "effective_annual", months: 12, monthly_fees: 10 }, signal),
    ).toMatchObject({ monthly_rate: 0.9488792935, effective_annual_rate: 12, total_fees: 120 });
  });

  it("includes the schedule on request", () => {
    const result = calculate.run({ amount: 1000, rate: 0, rate_type: "monthly", months: 2, schedule: true }, signal);
    expect(result).toMatchObject({
      schedule: [
        { month: 1, payment: 500, interest: 0, principal: 500, fees: 0, balance: 500 },
        { month: 2, payment: 500, interest: 0, principal: 500, fees: 0, balance: 0 },
      ],
    });
  });

  it("explains what to fix", () => {
    const base = { amount: 1000, rate: 10, rate_type: "effective_annual", months: 12 };
    expect(calculate.run({ ...base, rate_type: "yearly" }, signal)).toEqual({ error: expect.stringContaining("rate_type") });
    expect(calculate.run({ ...base, amount: "1000" }, signal)).toEqual({ error: expect.stringContaining("amount") });
    expect(calculate.run({ ...base, rate: 150, rate_type: "monthly" }, signal)).toEqual({ error: expect.stringContaining("rate") });
    expect(calculate.run({ ...base, months: 6.5 }, signal)).toEqual({ error: expect.stringContaining("months") });
    expect(calculate.run({ ...base, monthly_fees: -1 }, signal)).toEqual({ error: expect.stringContaining("monthly_fees") });
  });
});
