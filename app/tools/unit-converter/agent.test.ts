import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [convertUnits] = agentTools("es");
const signal = new AbortController().signal;

describe("convert_units", () => {
  it("is a read-only tool that lists every unit of the page", () => {
    expect(convertUnits.name).toBe("convert_units");
    expect(convertUnits.readOnly).toBe(true);
    expect(convertUnits.input).toMatchObject({ required: ["value", "from", "to"] });
    const units = (convertUnits.input as { properties: { from: { enum: string[] } } }).properties.from.enum;
    expect(units).toHaveLength(31);
    expect(units).toEqual(expect.arrayContaining(["mm", "in", "lb", "c", "f", "k", "gal", "floz", "ha", "acre", "kmh", "kn"]));
    expect(convertUnits.description).toContain("temperature: c (Celsius), f (Fahrenheit), k (Kelvin)");
  });

  it("converts like the page", () => {
    expect(convertUnits.run({ value: 12, from: "in", to: "cm" }, signal)).toEqual({ value: 30.48 });
    expect(convertUnits.run({ value: 10, from: "lb", to: "kg" }, signal)).toEqual({ value: 4.5359237 });
    expect(convertUnits.run({ value: 68, from: "f", to: "c" }, signal)).toEqual({ value: 20 });
    expect(convertUnits.run({ value: -40, from: "c", to: "f" }, signal)).toEqual({ value: -40 });
    expect(convertUnits.run({ value: 0, from: "k", to: "c" }, signal)).toEqual({ value: -273.15 });
    expect(convertUnits.run({ value: 5, from: "gal", to: "l" }, signal)).toEqual({ value: 18.92705892 });
    expect(convertUnits.run({ value: 10, from: "acre", to: "ha" }, signal)).toEqual({ value: 4.0468564224 });
    expect(convertUnits.run({ value: 60, from: "mph", to: "kmh" }, signal)).toEqual({ value: 96.56064 });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(convertUnits.run({ value: "12", from: "in", to: "cm" }, signal)).toEqual({
      error: "Send value as a number, like 12 or -3.5.",
    });
    expect(convertUnits.run({ value: 12, from: "inch", to: "cm" }, signal)).toEqual({
      error: expect.stringContaining("Choose from and to among these units: length: mm, cm, m, km, in (inches)"),
    });
    expect(convertUnits.run({ value: 12, from: "in", to: "lb" }, signal)).toEqual({
      error: "in measures length and lb measures weight: choose two units of the same kind.",
    });
  });
});
