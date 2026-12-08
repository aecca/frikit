import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { formFrom, initial, linkFields, linkValues } from "./link";

describe("finiquito link", () => {
  it("reads back an unjustified dismissal", () => {
    const form = {
      ...initial,
      start: "2019-05-02",
      end: "2026-10-31",
      exit: "unjustified" as const,
      monthly: "18,500.50",
      pendingDays: "6",
      border: true,
      bonusPaid: true,
    };
    const written = writeLink(linkFields, linkValues(form, "2026-10-31", { border: true, bonusPaid: true }), "en-US");
    expect(written).toBe(
      "start=2019-05-02&end=2026-10-31&exit=unjustified&monthly=18500.5&bonusdays=15&vacationrate=25&pending=6&unpaid=&border=1&bonuspaid=1",
    );
    expect(formFrom(readLink(linkFields, written, "en-US"))).toEqual({ ...form, monthly: "18500.5" });
    expect(formFrom(readLink(linkFields, written, "es-AR")).monthly).toBe("18500,5");
  });

  it("leaves out the checkboxes the case does not show", () => {
    const written = writeLink(linkFields, linkValues(initial, "2026-12-07", { border: false, bonusPaid: false }), "en-US");
    expect(written).not.toMatch(/border|bonuspaid/);
  });

  it("ignores values the calculator rejects", () => {
    expect(formFrom(readLink(linkFields, "#exit=fired&monthly=-100&bonusdays=1000000000&end=2026-02-31", "en-US"))).toEqual(initial);
  });
});
