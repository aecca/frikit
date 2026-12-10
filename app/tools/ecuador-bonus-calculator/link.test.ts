import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { formFrom, initial, linkFields, linkValues } from "./link";

describe("Ecuador bonus link", () => {
  it("reads back a 13th with the pay and the dates", () => {
    const form = { ...initial, payBy: "2026-12-24", pay: "1.250,50", start: "2026-03-15", end: "2026-10-31" };
    const written = writeLink(linkFields, linkValues(form, "2026-12-24"), "es-AR");
    expect(written).toBe("bonus=thirteenth&period=2026-12-24&mode=accumulated&pay=1250.5&start=2026-03-15&end=2026-10-31");
    expect(formFrom(readLink(linkFields, written, "es-AR"))).toEqual({ ...form, pay: "1250,5" });
  });

  it("keeps the region and leaves out the pay for the 14th", () => {
    const form = { ...initial, bonus: "fourteenth" as const, region: "costa" as const, mode: "monthly" as const };
    const written = writeLink(linkFields, linkValues(form, "2027-03-15"), "en-US");
    expect(written).toBe("bonus=fourteenth&region=costa&period=2027-03-15&mode=monthly&start=&end=");
    expect(formFrom(readLink(linkFields, written, "en-US"))).toEqual({ ...form, payBy: "2027-03-15" });
  });

  it("ignores values the calculator rejects", () => {
    expect(formFrom(readLink(linkFields, "#bonus=fifteenth&region=oriente&period=2026-02-30&pay=abc&start=ayer", "en-US"))).toEqual(initial);
  });
});
