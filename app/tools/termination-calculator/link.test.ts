import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { formFrom, initial, linkFields, linkValues } from "./link";

describe("termination link", () => {
  it("reads back an agreement with its FGTS balance", () => {
    const form = {
      ...initial,
      start: "2021-02-01",
      end: "2026-09-15",
      reason: "agreement" as const,
      notice: "worked" as const,
      salary: "4.200,00",
      fgts: "18.350,90",
      expiredDays: "30",
    };
    const written = writeLink(linkFields, linkValues(form, "2026-09-15"), "pt-BR");
    expect(written).toBe(
      "start=2021-02-01&end=2026-09-15&reason=agreement&notice=worked&salary=4200&variable=&fgts=18350.9&expired=30&double=",
    );
    expect(formFrom(readLink(linkFields, written, "pt-BR"))).toEqual({ ...form, salary: "4200", fgts: "18350,9" });
  });

  it("leaves out the notice and the balance when the reason has none", () => {
    expect(writeLink(linkFields, linkValues({ ...initial, reason: "cause" }, "2026-12-07"), "en-US")).toBe(
      "start=&end=2026-12-07&reason=cause&salary=3000&variable=&expired=&double=",
    );
  });

  it("ignores values the calculator rejects", () => {
    expect(formFrom(readLink(linkFields, "#reason=quit&notice=none&salary=1e5&start=2026-1-1", "en-US"))).toEqual(initial);
  });
});
