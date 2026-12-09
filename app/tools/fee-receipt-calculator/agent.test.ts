import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";
import { calculateFee } from "./logic";

const [fee] = agentTools("es");

function run(input: Record<string, unknown>) {
  return fee.run(input, new AbortController().signal);
}

describe("calculate_peru_fee_receipt", () => {
  it("is one read-only tool that needs the amount", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["calculate_peru_fee_receipt"]);
    expect(fee.readOnly).toBe(true);
    expect(fee.input).toMatchObject({ type: "object", required: ["amount"], properties: { from: { enum: ["gross", "net"], default: "gross" } } });
    expect(fee.description).toContain("withholds 8 % when the receipt is over S/ 1,500");
    expect(fee.description).toContain("S/ 48,125 (the 2026 limit)");
  });

  it("withholds 8 % only above S/ 1,500", () => {
    expect(run({ amount: 2500 })).toEqual({ gross: 2500, withholding: 200, net: 2300 });
    expect(run({ amount: 1500 })).toEqual({ gross: 1500, withholding: 0, net: 1500 });
    expect(run({ amount: 5000, suspended: true })).toEqual({ gross: 5000, withholding: 0, net: 5000 });
  });

  it("finds the receipt that leaves what the worker wants to get", () => {
    expect(run({ amount: 2000, from: "net" })).toEqual({ gross: 2173.91, withholding: 173.91, net: 2000 });
  });

  it("gives what the page shows for the same details", () => {
    for (const [amount, from, suspended] of [[1630.45, "gross", false], [1500.01, "net", false], [9876.54, "net", true]] as const) {
      const page = calculateFee(amount, from, suspended);
      expect(run({ amount, from, suspended })).toEqual({ gross: page.gross, withholding: page.retention, net: page.net });
    }
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({})).toEqual({ error: "Send amount as a number from 0 to under 1,000,000,000, like 2500." });
    expect(run({ amount: "2500" })).toEqual({ error: "Send amount as a number from 0 to under 1,000,000,000, like 2500." });
    expect(run({ amount: 2500, from: "receipt" })).toEqual({ error: "Set from to one of gross, net, or leave it out." });
    expect(run({ amount: 2500, suspended: 1 })).toEqual({ error: "Set suspended to true or false, or leave it out." });
  });
});
