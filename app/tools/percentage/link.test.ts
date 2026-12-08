import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields, linkValues, pairsFrom, startingPairs } from "./link";

describe("percentage link", () => {
  it("reads back every pair", () => {
    const pairs = { first: { a: "12,5", b: "1.200" }, second: { a: "", b: "80" }, third: { a: "-3", b: "4" } };
    const written = writeLink(linkFields, linkValues(pairs), "es-AR");
    expect(written).toBe("pct=12.5&of=1200&part=&total=80&from=-3&to=4");
    expect(pairsFrom(readLink(linkFields, written, "es-AR"))).toEqual({ ...pairs, first: { a: "12,5", b: "1200" } });
    expect(pairsFrom(readLink(linkFields, written, "en-US")).first).toEqual({ a: "12.5", b: "1200" });
  });

  it("keeps the starting pair for missing or broken values", () => {
    expect(pairsFrom(readLink(linkFields, "#pct=abc&to=9", "en-US"))).toEqual({
      ...startingPairs,
      third: { a: startingPairs.third.a, b: "9" },
    });
  });
});
