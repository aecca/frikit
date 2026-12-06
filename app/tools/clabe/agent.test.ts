import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [check] = agentTools("es");
const signal = new AbortController().signal;

describe("check_mexico_clabe", () => {
  it("is a read-only tool that takes a list of numbers, like the page", () => {
    expect(check.name).toBe("check_mexico_clabe");
    expect(check.readOnly).toBe(true);
    expect(check.input).toMatchObject({
      required: ["numbers"],
      properties: { numbers: { type: "array", items: { type: "string" }, maxItems: 5000 } },
    });
  });

  it("checks each number, skipping blank ones, and says what it found or what is wrong", () => {
    const numbers = ["0121 8000 4040 4040 62", "", "722969012345678902", "012180004040404063", "131580000000004440"];
    expect(check.run({ numbers }, signal)).toEqual({
      validCount: 2,
      invalidCount: 2,
      results: [
        {
          number: "0121 8000 4040 4040 62",
          valid: true,
          formatted: "012180004040404062",
          bank: { code: "012", name: "BBVA México" },
          plaza: { code: "180", city: "Ciudad de México", state: "Ciudad de México" },
        },
        {
          number: "722969012345678902",
          valid: true,
          formatted: "722969012345678902",
          bank: { code: "722", name: "Mercado Pago" },
          plaza: { code: "969" },
        },
        { number: "012180004040404063", valid: false, problem: "checkDigit" },
        { number: "131580000000004440", valid: false, problem: "prefix" },
      ],
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(check.run({}, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: "012180004040404062" }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [12] }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [" ", ""] }, signal)).toEqual({ error: "Send from 1 to 5000 CLABE numbers in numbers." });
    expect(check.run({ numbers: Array.from({ length: 5001 }, () => "1") }, signal)).toEqual({
      error: "Send from 1 to 5000 CLABE numbers in numbers.",
    });
  });
});
