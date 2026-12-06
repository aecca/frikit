import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [check] = agentTools("es");
const signal = new AbortController().signal;

describe("check_chile_rut", () => {
  it("is a read-only tool that takes a list of numbers, like the page", () => {
    expect(check.name).toBe("check_chile_rut");
    expect(check.readOnly).toBe(true);
    expect(check.input).toMatchObject({
      required: ["numbers"],
      properties: { numbers: { type: "array", items: { type: "string" }, maxItems: 5000 } },
    });
  });

  it("checks each number, skipping blank ones, and says what is wrong with the invalid ones", () => {
    expect(check.run({ numbers: ["123456785", "18765436k", "12.345.678-4", "12.34K.678-5"] }, signal)).toEqual({
      validCount: 2,
      invalidCount: 2,
      results: [
        { number: "123456785", valid: true, formatted: "12.345.678-5" },
        { number: "18765436k", valid: true, formatted: "18.765.436-K" },
        { number: "12.345.678-4", valid: false, problem: "checkDigit" },
        { number: "12.34K.678-5", valid: false, problem: "format" },
      ],
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(check.run({}, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: "x" }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [12345678909] }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [" ", ""] }, signal)).toEqual({ error: "Send from 1 to 5000 RUT or RUN numbers in numbers." });
    expect(check.run({ numbers: Array.from({ length: 5001 }, () => "1") }, signal)).toEqual({
      error: "Send from 1 to 5000 RUT or RUN numbers in numbers.",
    });
  });
});
