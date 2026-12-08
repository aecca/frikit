import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields } from "./link";

describe("vat link", () => {
  it("reads back mode, country, amount and rate", () => {
    const written = writeLink(linkFields, { mode: "remove", country: "mx", amount: "1.234,5", rate: "16 %" }, "es-AR");
    expect(written).toBe("mode=remove&country=mx&amount=1234.5&rate=16");
    expect(readLink(linkFields, `#${written}`, "es-AR")).toEqual({ mode: "remove", country: "mx", amount: "1234,5", rate: "16" });
    expect(readLink(linkFields, `#${written}`, "en-US")).toEqual({ mode: "remove", country: "mx", amount: "1234.5", rate: "16" });
  });

  it("stores the amount the calculator uses", () => {
    expect(writeLink(linkFields, { amount: "10.005" }, "en-US")).toBe("amount=10.01");
    expect(writeLink(linkFields, { country: "other", rate: "" }, "en-US")).toBe("country=other&rate=");
  });

  it("ignores values the calculator would reject", () => {
    expect(readLink(linkFields, "#mode=both&country=zz&amount=10000000000000&rate=100", "en-US")).toEqual({});
  });
});
