import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields, start, valuesFrom } from "./link";

describe("math grapher link", () => {
  it("reads back formulas, view and calculus points", () => {
    const values = {
      ...start,
      angle: "deg" as const,
      calc: "2^10 / (3 + 1)",
      f: "x^3 - 2x + 1",
      h: "abs(x) * cos(x)",
      view: { xMin: -7, xMax: 7, yMin: -4.2, yMax: 4.2 },
      x0: "1e3",
      b: "2.5",
    };
    const written = writeLink(linkFields, values, "es-AR");
    expect(written).toBe(
      "angle=deg&calc=2%5E10+/+%283+%2B+1%29&f=x%5E3+-+2x+%2B+1&g=0.2*x%5E2+-+2&h=abs%28x%29+*+cos%28x%29&view=-7,7,-4.2,4.2&x0=1000&a=0&b=2.5",
    );
    expect(valuesFrom(readLink(linkFields, written, "es-AR"))).toEqual({ ...values, x0: "1000" });
  });

  it("does not store text that is not a formula", () => {
    expect(writeLink(linkFields, { f: "Ana María", calc: "x + 1", x0: "uno" }, "en-US")).toBe("");
    expect(writeLink(linkFields, { f: "", h: "" }, "en-US")).toBe("f=&h=");
  });

  it("ignores views that are not boxes and broken formulas", () => {
    expect(readLink(linkFields, "#view=5,1,0,1&f=sin(&g=hola&x0=1,5&angle=grad", "en-US")).toEqual({});
  });
});
