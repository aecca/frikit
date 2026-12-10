import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { formFrom, initial, linkFields, linkValues } from "./link";

describe("chile finiquito link", () => {
  it("reads back an unjustified dismissal with a typed UF", () => {
    const form = {
      ...initial,
      start: "2019-04-01",
      end: "2026-11-30",
      cause: "misconduct" as const,
      unjustified: true,
      implausible: true,
      salary: "1,200,000",
      extras: "300,000",
      unpaidDays: "5",
      vacationDays: "7.5",
      southern: true,
      uf: "41,439.89",
    };
    const written = writeLink(linkFields, linkValues(form, "2026-11-30"), "en-US");
    expect(written).toBe(
      "start=2019-04-01&end=2026-11-30&cause=misconduct&unjustified=1&implausible=1&salary=1200000&extras=300000&unpaid=5&vacation=7.5&south=1&uf=41439.89",
    );
    expect(formFrom(readLink(linkFields, written, "en-US"))).toEqual({ ...form, salary: "1200000", extras: "300000", uf: "41439.89" });
    expect(formFrom(readLink(linkFields, written, "es-CL")).uf).toBe("41439,89");
  });

  it("leaves out the court checkboxes on a resignation and the notice outside the company's needs", () => {
    const written = writeLink(linkFields, linkValues({ ...initial, cause: "resignation", unjustified: true, noticeGiven: true }, "2026-11-30"), "en-US");
    expect(written).not.toMatch(/unjustified|implausible|notice|uf=/);
    expect(writeLink(linkFields, linkValues({ ...initial, noticeGiven: true }, "2026-11-30"), "en-US")).toMatch(/notice=1/);
  });

  it("ignores values the calculator rejects", () => {
    expect(formFrom(readLink(linkFields, "#cause=fired&salary=-100&uf=abc&end=2026-02-31", "en-US"))).toEqual(initial);
  });
});
