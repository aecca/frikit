import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { formFrom, initial, linkFields, linkValues } from "./link";

describe("Ecuador settlement link", () => {
  it("reads back a dismissal with one-sum bonuses and the paid 13th", () => {
    const form = {
      ...initial,
      start: "2019-02-18",
      end: "2026-12-07",
      reason: "dismissal" as const,
      region: "costa" as const,
      mode: "accumulated" as const,
      salary: "1.200,00",
      variable: "150",
      unusedDays: "10",
      fundMonths: "2",
      paid: true,
    };
    const written = writeLink(linkFields, linkValues(form, "2026-12-07", true), "es-AR");
    expect(written).toBe(
      "start=2019-02-18&end=2026-12-07&reason=dismissal&region=costa&mode=accumulated&salary=1200&variable=150&unused=10&fund=2&paid=1",
    );
    expect(formFrom(readLink(linkFields, written, "es-AR"))).toEqual({ ...form, salary: "1200" });
  });

  it("leaves out the paid box when nothing is pending", () => {
    expect(writeLink(linkFields, linkValues(initial, "2026-12-09", false), "en-US")).toBe(
      "start=&end=2026-12-09&reason=resignation&region=sierra&mode=monthly&salary=800&variable=&unused=&fund=",
    );
  });

  it("ignores values the calculator rejects", () => {
    expect(formFrom(readLink(linkFields, "#start=2026-02-30&end=mañana&reason=quit&region=oriente&mode=yearly&salary=abc&paid=yes", "en-US"))).toEqual(initial);
  });
});
