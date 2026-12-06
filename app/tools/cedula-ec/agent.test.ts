import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [check] = agentTools("es");
const signal = new AbortController().signal;

describe("check_ecuador_id", () => {
  it("is a read-only tool that takes a list of numbers, like the page", () => {
    expect(check.name).toBe("check_ecuador_id");
    expect(check.readOnly).toBe(true);
    expect(check.input).toMatchObject({
      required: ["numbers"],
      properties: { numbers: { type: "array", items: { type: "string" }, maxItems: 5000 } },
    });
  });

  it("checks each number, skipping blank ones, and says what it found or what is wrong", () => {
    const numbers = ["171430710-3", "", "1792060346001", "1760001550001", "9999999999999", "1714307104", "1714307103000"];
    expect(check.run({ numbers }, signal)).toEqual({
      validCount: 4,
      invalidCount: 2,
      results: [
        { number: "171430710-3", valid: true, formatted: "1714307103", kind: "cedula", province: "Pichincha" },
        { number: "1792060346001", valid: true, formatted: "1792060346001", kind: "company", province: "Pichincha" },
        { number: "1760001550001", valid: true, formatted: "1760001550001", kind: "public", province: "Pichincha" },
        { number: "9999999999999", valid: true, formatted: "9999999999999", kind: "finalConsumer" },
        { number: "1714307104", valid: false, problem: "checkDigit" },
        { number: "1714307103000", valid: false, problem: "format" },
      ],
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(check.run({}, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: "1714307103" }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [1714307103] }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [" ", ""] }, signal)).toEqual({ error: "Send from 1 to 5000 cédula or RUC numbers in numbers." });
    expect(check.run({ numbers: Array.from({ length: 5001 }, () => "1") }, signal)).toEqual({
      error: "Send from 1 to 5000 cédula or RUC numbers in numbers.",
    });
  });
});
