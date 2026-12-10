import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { formFrom, initial, linkFields, linkValues } from "./link";

describe("colombia settlement link", () => {
  it("reads back a dismissal from a fixed-term contract", () => {
    const form = {
      ...initial,
      start: "2026-02-01",
      end: "2026-12-10",
      salary: "3,500,000.50",
      dismissed: true,
      contract: "fixed" as const,
      agreedEnd: "2027-01-31",
      unpaidDays: "10",
      vacationTaken: "6",
      premiumPaid: true,
    };
    const written = writeLink(linkFields, linkValues(form, "2026-12-10", { premiumPaid: true }), "en-US");
    expect(written).toBe(
      "start=2026-02-01&end=2026-12-10&salary=3500000.5&dismissed=1&contract=fixed&agreedend=2027-01-31&unpaid=10&vacation=6&premiumpaid=1",
    );
    expect(formFrom(readLink(linkFields, written, "en-US"))).toEqual({ ...form, salary: "3500000.5" });
    expect(formFrom(readLink(linkFields, written, "es-CO")).salary).toBe("3500000,5");
  });

  it("leaves out what the case does not show", () => {
    const written = writeLink(linkFields, linkValues({ ...initial, contract: "fixed", agreedEnd: "2027-01-31" }, "2026-11-10", { premiumPaid: false }), "en-US");
    expect(written).not.toMatch(/contract|agreedend|premiumpaid/);
  });

  it("ignores values the calculator rejects", () => {
    expect(formFrom(readLink(linkFields, "#contract=forever&salary=-100&unpaid=1000000000&end=2026-02-31", "en-US"))).toEqual(initial);
  });
});
