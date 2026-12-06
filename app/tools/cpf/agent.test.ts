import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [check] = agentTools("es");
const signal = new AbortController().signal;

describe("check_brazil_cpf", () => {
  it("is a read-only tool that takes a list of numbers, like the page", () => {
    expect(check.name).toBe("check_brazil_cpf");
    expect(check.readOnly).toBe(true);
    expect(check.input).toMatchObject({
      required: ["numbers"],
      properties: { numbers: { type: "array", items: { type: "string" }, maxItems: 5000 } },
    });
  });

  it("checks each number, skipping blank ones, and says what is wrong with the invalid ones", () => {
    expect(check.run({ numbers: ["12345678909", "012.345.678-90", "111.111.111-11", "123.456.789-08"] }, signal)).toEqual({
      validCount: 2,
      invalidCount: 2,
      results: [
        { number: "12345678909", valid: true, formatted: "123.456.789-09", states: ["PR", "SC"] },
        { number: "012.345.678-90", valid: true, formatted: "012.345.678-90", states: ["SP"] },
        { number: "111.111.111-11", valid: false, problem: "repeated" },
        { number: "123.456.789-08", valid: false, problem: "checkDigit" },
      ],
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(check.run({}, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: "x" }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [12345678909] }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [" ", ""] }, signal)).toEqual({ error: "Send from 1 to 5000 CPF numbers in numbers." });
    expect(check.run({ numbers: Array.from({ length: 5001 }, () => "1") }, signal)).toEqual({
      error: "Send from 1 to 5000 CPF numbers in numbers.",
    });
  });
});
