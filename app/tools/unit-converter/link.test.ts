import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields, linkValues, pairFrom, startingPair } from "./link";

describe("unit converter link", () => {
  it("reads back the magnitude, both units and the typed side", () => {
    const written = writeLink(linkFields, linkValues("temperature", { from: "c", to: "k", source: "to", text: "-0,5" }), "es-AR");
    expect(written).toBe("kind=temperature&from=c&to=k&value=-0.5&side=to");
    const found = readLink(linkFields, written, "en-US");
    expect(found.kind).toBe("temperature");
    expect(pairFrom(found, "temperature")).toEqual({ from: "c", to: "k", source: "to", text: "-0.5" });
  });

  it("keeps the example units when the linked ones do not fit the magnitude", () => {
    const found = readLink(linkFields, "#kind=weight&from=km&to=kg&value=3", "en-US");
    expect(pairFrom(found, "weight")).toEqual({ ...startingPair("weight"), text: "3" });
    expect(pairFrom(readLink(linkFields, "kind=area&from=ha&to=ha", "en-US"), "area")).toEqual(startingPair("area"));
  });

  it("ignores unknown magnitudes and units", () => {
    expect(readLink(linkFields, "kind=time&from=s&to=h&value=abc&side=up", "en-US")).toEqual({});
  });
});
