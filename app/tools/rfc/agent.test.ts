import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [check] = agentTools("es");
const signal = new AbortController().signal;

describe("check_mexico_rfc", () => {
  it("is a read-only tool that takes a list of numbers, like the page", () => {
    expect(check.name).toBe("check_mexico_rfc");
    expect(check.readOnly).toBe(true);
    expect(check.input).toMatchObject({
      required: ["numbers"],
      properties: { numbers: { type: "array", items: { type: "string" }, maxItems: 5000 } },
    });
  });

  it("checks each number, skipping blank ones, and says what is wrong with the invalid ones", () => {
    expect(check.run({ numbers: ["gode 561231 gr8", "CTR140305K79", "XAXX010101000", "GODE561331GR8", "GODE561231GR9"] }, signal)).toEqual({
      validCount: 3,
      invalidCount: 2,
      results: [
        { number: "gode 561231 gr8", valid: true, rfc: "GODE561231GR8", kind: "person", date: "1956-12-31" },
        { number: "CTR140305K79", valid: true, rfc: "CTR140305K79", kind: "company", date: "2014-03-05" },
        { number: "XAXX010101000", valid: true, rfc: "XAXX010101000", kind: "general" },
        { number: "GODE561331GR8", valid: false, problem: "date" },
        { number: "GODE561231GR9", valid: false, problem: "checkDigit" },
      ],
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(check.run({}, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: "x" }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [12345678909] }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [" ", ""] }, signal)).toEqual({ error: "Send from 1 to 5000 RFC numbers in numbers." });
    expect(check.run({ numbers: Array.from({ length: 5001 }, () => "1") }, signal)).toEqual({
      error: "Send from 1 to 5000 RFC numbers in numbers.",
    });
  });
});
