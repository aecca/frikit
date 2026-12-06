import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [check] = agentTools("es");
const signal = new AbortController().signal;

describe("check_mexico_curp", () => {
  it("is a read-only tool that takes a list of numbers, like the page", () => {
    expect(check.name).toBe("check_mexico_curp");
    expect(check.readOnly).toBe(true);
    expect(check.input).toMatchObject({
      required: ["numbers"],
      properties: { numbers: { type: "array", items: { type: "string" }, maxItems: 5000 } },
    });
  });

  it("checks each number, skipping blank ones, and says what is wrong with the invalid ones", () => {
    expect(check.run({ numbers: ["hegg-560427-mvzrrl-04", "MAKS000229MNERMFA2", "HEGG561327MVZRRL04", "HEGG560427MVZRRL05"] }, signal)).toEqual({
      validCount: 2,
      invalidCount: 2,
      results: [
        {
          number: "hegg-560427-mvzrrl-04",
          valid: true,
          curp: "HEGG560427MVZRRL04",
          sex: "M",
          birth: "1956-04-27",
          state: "VZ",
          stateName: "Veracruz",
        },
        { number: "MAKS000229MNERMFA2", valid: true, curp: "MAKS000229MNERMFA2", sex: "M", birth: "2000-02-29", state: "NE" },
        { number: "HEGG561327MVZRRL04", valid: false, problem: "date" },
        { number: "HEGG560427MVZRRL05", valid: false, problem: "checkDigit" },
      ],
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(check.run({}, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: "x" }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [12345678909] }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [" ", ""] }, signal)).toEqual({ error: "Send from 1 to 5000 CURP numbers in numbers." });
    expect(check.run({ numbers: Array.from({ length: 5001 }, () => "1") }, signal)).toEqual({
      error: "Send from 1 to 5000 CURP numbers in numbers.",
    });
  });
});
