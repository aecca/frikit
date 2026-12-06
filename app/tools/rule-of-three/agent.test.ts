import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [solve] = agentTools("es");
const signal = new AbortController().signal;

describe("solve_rule_of_three", () => {
  it("is a read-only tool with the page's three values and kind of proportion", () => {
    expect(solve.name).toBe("solve_rule_of_three");
    expect(solve.readOnly).toBe(true);
    expect(solve.input).toMatchObject({
      required: ["a", "b", "c"],
      properties: { proportion: { enum: ["direct", "inverse"], default: "direct" } },
    });
  });

  it("solves a direct proportion and writes out the working in the page's language", () => {
    expect(solve.run({ a: 3, b: 12, c: 5 }, signal)).toEqual({ x: 20, working: "x = 12 × 5 ÷ 3 = 20" });
    expect(agentTools("en")[0].run({ a: 3, b: 1.5, c: 1000 }, signal)).toEqual({
      x: 500,
      working: "x = 1.5 × 1,000 ÷ 3 = 500",
    });
  });

  it("solves an inverse proportion", () => {
    expect(solve.run({ a: 3, b: 12, c: 5, proportion: "inverse" }, signal)).toEqual({ x: 7.2, working: "x = 3 × 12 ÷ 5 = 7.2" });
    expect(solve.run({ a: 2, b: -3, c: 4, proportion: "inverse" }, signal)).toEqual({ x: -1.5, working: "x = 2 × (−3) ÷ 4 = −1.5" });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(solve.run({ a: 3, b: "12" }, signal)).toEqual({ error: "Send b and c as numbers, like 3 or 12.5." });
    expect(solve.run({ a: 3, b: 12, c: 5, proportion: "reverse" }, signal)).toEqual({ error: "Set proportion to direct or inverse." });
    expect(solve.run({ a: 0, b: 12, c: 5 }, signal)).toEqual({ error: expect.stringContaining("a can't be 0") });
    expect(solve.run({ a: 3, b: 12, c: 0, proportion: "inverse" }, signal)).toEqual({ error: expect.stringContaining("c can't be 0") });
  });
});
