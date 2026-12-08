import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields, start, valuesFrom } from "./link";

describe("rule of three link", () => {
  it("reads back the mode and the three values", () => {
    const written = writeLink(linkFields, { mode: "inverse", a: "4", b: "1.500", c: "2,5" }, "es-AR");
    expect(written).toBe("mode=inverse&a=4&b=1500&c=2.5");
    expect(valuesFrom(readLink(linkFields, written, "es-AR"))).toEqual({ mode: "inverse", a: "4", b: "1500", c: "2,5" });
    expect(valuesFrom(readLink(linkFields, written, "en-US"))).toEqual({ mode: "inverse", a: "4", b: "1500", c: "2.5" });
  });

  it("ignores values it cannot read", () => {
    expect(valuesFrom(readLink(linkFields, "#mode=reverse&a=tres&c=", "en-US"))).toEqual({ ...start, c: "" });
  });
});
