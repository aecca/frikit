import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { formFrom, linkFields, linkValues, samples } from "./link";

describe("minimum payment link", () => {
  it("reads back a card from Mexico", () => {
    const form = { balance: "18.500,50", rate: "52", limit: "60.000", factor: "24", fixed: "2.000" };
    const written = writeLink(linkFields, linkValues("MX", form), "es-AR");
    expect(written).toBe("country=MX&balance=18500.5&rate=52&limit=60000&fixed=2000");
    const found = readLink(linkFields, written, "es-AR");
    expect(found.country).toBe("MX");
    expect(formFrom(found, "MX")).toEqual({ balance: "18500,5", rate: "52", limit: "60000", factor: "24", fixed: "2000" });
  });

  it("reads back a card from Peru", () => {
    const written = writeLink(linkFields, linkValues("PE", { ...samples.PE, factor: "36", fixed: "" }), "en-US");
    expect(written).toBe("country=PE&balance=5000&rate=75&factor=36&fixed=");
    expect(formFrom(readLink(linkFields, written, "en-US"), "PE")).toEqual({ ...samples.PE, factor: "36" });
  });

  it("ignores amounts the calculator rejects", () => {
    expect(readLink(linkFields, "#country=AR&balance=-5&rate=1000000000", "en-US")).toEqual({});
  });
});
