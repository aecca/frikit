import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [check] = agentTools("es");
const signal = new AbortController().signal;

describe("check_argentina_cbu", () => {
  it("is a read-only tool that takes a list of numbers, like the page", () => {
    expect(check.name).toBe("check_argentina_cbu");
    expect(check.readOnly).toBe(true);
    expect(check.input).toMatchObject({
      required: ["numbers"],
      properties: { numbers: { type: "array", items: { type: "string" }, maxItems: 5000 } },
    });
  });

  it("checks each number, skipping blank ones, and says what it found or what is wrong", () => {
    const numbers = ["01105995-20000038632921", " ", "0000003101234567890126", "0110599520000038632922", "011059952000003863292"];
    expect(check.run({ numbers }, signal)).toEqual({
      validCount: 2,
      invalidCount: 2,
      results: [
        {
          number: "01105995-20000038632921",
          valid: true,
          formatted: "0110599520000038632921",
          kind: "cbu",
          bank: { code: "011", name: "Banco Nación" },
          branch: "0599",
        },
        { number: "0000003101234567890126", valid: true, formatted: "0000003101234567890126", kind: "cvu", provider: "0003" },
        { number: "0110599520000038632922", valid: false, problem: "checkDigit" },
        { number: "011059952000003863292", valid: false, problem: "length" },
      ],
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(check.run({}, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: "0110599520000038632921" }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [11] }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [" ", ""] }, signal)).toEqual({ error: "Send from 1 to 5000 CBU or CVU numbers in numbers." });
    expect(check.run({ numbers: Array.from({ length: 5001 }, () => "1") }, signal)).toEqual({
      error: "Send from 1 to 5000 CBU or CVU numbers in numbers.",
    });
  });
});
