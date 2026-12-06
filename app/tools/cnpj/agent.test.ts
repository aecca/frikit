import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [check] = agentTools("es");
const signal = new AbortController().signal;

describe("check_brazil_cnpj", () => {
  it("is a read-only tool that takes a list of numbers, like the page", () => {
    expect(check.name).toBe("check_brazil_cnpj");
    expect(check.readOnly).toBe(true);
    expect(check.input).toMatchObject({
      required: ["numbers"],
      properties: { numbers: { type: "array", items: { type: "string" }, maxItems: 5000 } },
    });
  });

  it("checks each number, skipping blank ones, and says what is wrong with the invalid ones", () => {
    expect(check.run({ numbers: ["12.345.678/0001-95", "12abc34501de35", "12.ABC.345/01DE-3A", "12.ABC.345/01DE-36"] }, signal)).toEqual({
      validCount: 2,
      invalidCount: 2,
      results: [
        { number: "12.345.678/0001-95", valid: true, formatted: "12.345.678/0001-95", order: "0001", headOffice: true },
        { number: "12abc34501de35", valid: true, formatted: "12.ABC.345/01DE-35", order: "01DE", headOffice: false },
        { number: "12.ABC.345/01DE-3A", valid: false, problem: "format" },
        { number: "12.ABC.345/01DE-36", valid: false, problem: "checkDigit" },
      ],
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(check.run({}, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: "x" }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [12345678909] }, signal)).toEqual({ error: expect.stringContaining("Send numbers as a list of strings") });
    expect(check.run({ numbers: [" ", ""] }, signal)).toEqual({ error: "Send from 1 to 5000 CNPJ numbers in numbers." });
    expect(check.run({ numbers: Array.from({ length: 5001 }, () => "1") }, signal)).toEqual({
      error: "Send from 1 to 5000 CNPJ numbers in numbers.",
    });
  });
});
