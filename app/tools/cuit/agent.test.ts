import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [check] = agentTools("es");
const signal = new AbortController().signal;

describe("check_argentina_cuit", () => {
  it("is a read-only tool that takes a list of numbers, like the page", () => {
    expect(check.name).toBe("check_argentina_cuit");
    expect(check.readOnly).toBe(true);
    expect(check.input).toMatchObject({
      required: ["numbers"],
      properties: { numbers: { type: "array", items: { type: "string" }, maxItems: 5000 } },
    });
  });

  it("checks each number, skipping blank ones, and says what is wrong with the invalid ones", () => {
    expect(check.run({ numbers: ["20123456786", "30-50001091-2", "20-12345678-7", "20-1234567-6"] }, signal)).toEqual({
      validCount: 2,
      invalidCount: 2,
      results: [
        { number: "20123456786", valid: true, formatted: "20-12345678-6", kind: "person" },
        { number: "30-50001091-2", valid: true, formatted: "30-50001091-2", kind: "entity" },
        { number: "20-12345678-7", valid: false, problem: "checkDigit" },
        { number: "20-1234567-6", valid: false, problem: "length" },
      ],
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(check.run({}, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: "x" }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [12345678909] }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [" ", ""] }, signal)).toEqual({ error: "Send from 1 to 5000 CUIT or CUIL numbers in numbers." });
    expect(check.run({ numbers: Array.from({ length: 5001 }, () => "1") }, signal)).toEqual({
      error: "Send from 1 to 5000 CUIT or CUIL numbers in numbers.",
    });
  });
});
