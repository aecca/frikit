import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { formFrom, initial, linkFields, linkValues } from "./link";

describe("settlement link", () => {
  it("reads back a dismissal with a fixed term contract", () => {
    const form = {
      ...initial,
      start: "2024-03-01",
      end: "2026-11-30",
      reason: "dismissal" as const,
      contractEnd: "2027-02-28",
      salary: "3.400,50",
      family: true,
      health: "eps" as const,
      pendingDays: "12",
      expiredDays: "0",
      paid: true,
    };
    const written = writeLink(linkFields, linkValues(form, "2026-11-30", true), "es-AR");
    expect(written).toBe(
      "start=2024-03-01&end=2026-11-30&reason=dismissal&contract=2027-02-28&salary=3400.5&family=1&variable=&regime=general&health=eps&pending=12&expired=0&paid=1",
    );
    expect(formFrom(readLink(linkFields, written, "es-AR"))).toEqual({ ...form, salary: "3400,5" });
  });

  it("leaves out what the case does not use", () => {
    const written = writeLink(linkFields, linkValues({ ...initial, regime: "micro" }, "2026-12-07", false), "en-US");
    expect(written).toBe("start=&end=2026-12-07&reason=resignation&salary=2000&family=0&variable=&regime=micro&pending=&expired=");
  });

  it("ignores broken dates and amounts", () => {
    expect(formFrom(readLink(linkFields, "#start=2026-02-30&end=mañana&salary=abc&reason=quit", "en-US"))).toEqual(initial);
  });
});
