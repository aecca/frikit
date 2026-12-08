import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { calculate } from "~/lib/math-eval";
import { linkFields, plainExpression, shownExpression } from "./link";

describe("scientific calculator link", () => {
  it("keeps the calculation and the angle unit", () => {
    const written = writeLink(linkFields, { calc: "2×(1,5+π)−sin(30)", angle: "rad" }, "es-AR");
    expect(written).toBe("calc=2*%281.5%2Bpi%29-sin%2830%29&angle=rad");
    expect(readLink(linkFields, written, "es-AR")).toEqual({ calc: "2×(1,5+π)−sin(30)", angle: "rad" });
    expect(readLink(linkFields, written, "en-US")).toEqual({ calc: "2×(1.5+π)−sin(30)", angle: "rad" });
  });

  it("gives the same result after a round trip", () => {
    const shown = "3ʸ√(8)+5C2−7 mod 3+2E3+max(1,5;2)";
    const plain = plainExpression(shown, ",");
    expect(plain).toBe("3ʸ√(8)+5C2-7 mod 3+2E3+max(1.5,2)");
    expect(shownExpression(plain, ",")).toBe(shown);
    expect(calculate(plain).value).toBe(calculate(shown, { decimal: "," }).value);
  });

  it("leaves out calculations that cannot be read", () => {
    expect(writeLink(linkFields, { calc: "2+", angle: "deg" }, "en-US")).toBe("angle=deg");
    expect(writeLink(linkFields, { calc: "Ans×2", angle: "deg" }, "en-US")).toBe("angle=deg");
    expect(writeLink(linkFields, { calc: "1".repeat(301), angle: "deg" }, "en-US")).toBe("angle=deg");
    expect(readLink(linkFields, "#calc=2%2B%2B&angle=grad", "en-US")).toEqual({});
    expect(readLink(linkFields, "#calc=alert(1)", "en-US")).toEqual({});
  });

  it("keeps a math error so it can be shared", () => {
    expect(readLink(linkFields, "#calc=1/0", "en-US")).toEqual({ calc: "1÷0" });
  });
});
