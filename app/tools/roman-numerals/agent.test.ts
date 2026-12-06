import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [convert] = agentTools("es");
const signal = new AbortController().signal;

const year = {
  value: 1994,
  roman: "MCMXCIV",
  parts: [
    { roman: "M", value: 1000 },
    { roman: "CM", value: 900 },
    { roman: "XC", value: 90 },
    { roman: "IV", value: 4 },
  ],
};

describe("convert_roman_numeral", () => {
  it("is a read-only tool that takes one value", () => {
    expect(convert.name).toBe("convert_roman_numeral");
    expect(convert.readOnly).toBe(true);
    expect(convert.input).toMatchObject({ required: ["value"], properties: { value: { type: "string" } } });
  });

  it("converts both ways, like the page", () => {
    expect(convert.run({ value: "1994" }, signal)).toEqual(year);
    expect(convert.run({ value: 1994 }, signal)).toEqual(year);
    expect(convert.run({ value: "mcmxciv" }, signal)).toEqual(year);
    expect(convert.run({ value: " MMMCMXCIX " }, signal)).toMatchObject({ value: 3999 });
    expect(agentTools("pt")[0].run({ value: "1.994" }, signal)).toMatchObject({ roman: "MCMXCIV" });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(convert.run({ value: "IIII" }, signal)).toEqual({ error: "IIII isn't written the standard way: it is IV. Send IV instead." });
    expect(convert.run({ value: "0" }, signal)).toEqual({ error: expect.stringContaining("from 1 to 3999") });
    expect(convert.run({ value: 4000 }, signal)).toEqual({ error: expect.stringContaining("from 1 to 3999") });
    expect(convert.run({ value: "MMMM" }, signal)).toEqual({ error: expect.stringContaining("from 1 to 3999") });
    expect(convert.run({ value: 2.5 }, signal)).toEqual({ error: expect.stringContaining("no decimals") });
    expect(agentTools("pt")[0].run({ value: 1.234 }, signal)).toEqual({ error: expect.stringContaining("no decimals") });
    expect(convert.run({ value: "ABC" }, signal)).toEqual({ error: expect.stringContaining("only I, V, X, L, C, D and M") });
    expect(convert.run({ value: "IIX" }, signal)).toEqual({ error: expect.stringContaining("isn't a valid Roman numeral") });
    expect(convert.run({ value: "  " }, signal)).toEqual({ error: expect.stringContaining("empty") });
    expect(convert.run({}, signal)).toEqual({ error: "Send value as text, like 1994 or MCMXCIV." });
  });
});
