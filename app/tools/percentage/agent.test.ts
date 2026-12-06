import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [percentOf, whatPercent, percentChange] = agentTools("es");
const signal = new AbortController().signal;

describe("percentage tools", () => {
  it("offers the page's three questions as read-only tools", () => {
    expect([percentOf.name, whatPercent.name, percentChange.name]).toEqual([
      "calculate_percent_of",
      "calculate_what_percent",
      "calculate_percent_change",
    ]);
    expect([percentOf, whatPercent, percentChange].every((tool) => tool.readOnly)).toBe(true);
    expect(percentOf.input).toMatchObject({ required: ["percent", "number"], properties: { percent: { type: "number" } } });
    expect(whatPercent.input).toMatchObject({ required: ["part", "total"] });
    expect(percentChange.input).toMatchObject({ required: ["from", "to"] });
  });

  it("takes a percent of a number", () => {
    expect(percentOf.run({ percent: 15, number: 200 }, signal)).toEqual({ result: 30 });
    expect(percentOf.run({ percent: 18, number: 59.9 }, signal)).toEqual({ result: 10.782 });
  });

  it("finds what percent a part is", () => {
    expect(whatPercent.run({ part: 30, total: 200 }, signal)).toEqual({ percent: 15 });
    expect(whatPercent.run({ part: 1, total: 3 }, signal)).toEqual({ percent: 33.3333333333 });
  });

  it("measures a change up or down", () => {
    expect(percentChange.run({ from: 200, to: 250 }, signal)).toEqual({ percent: 25 });
    expect(percentChange.run({ from: 80, to: 60 }, signal)).toEqual({ percent: -25 });
    expect(percentChange.run({ from: -50, to: -25 }, signal)).toEqual({ percent: 50 });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(percentOf.run({ percent: "15", number: 200 }, signal)).toEqual({ error: "Send percent as a number, like 15 or 12.5." });
    expect(percentOf.run({}, signal)).toEqual({ error: "Send percent and number as numbers, like 15 or 12.5." });
    expect(whatPercent.run({ part: 5, total: 0 }, signal)).toEqual({ error: expect.stringContaining("can't be 0") });
    expect(percentChange.run({ from: 0, to: 10 }, signal)).toEqual({ error: expect.stringContaining("from") });
    expect(percentChange.run({ from: 1, to: Number.NaN }, signal)).toHaveProperty("error");
  });
});
