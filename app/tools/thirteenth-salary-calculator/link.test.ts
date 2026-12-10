import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { formFrom, initial, linkFields, readCount } from "./link";

describe("13th salary link", () => {
  it("reads back someone hired in the year with dependents", () => {
    const form = { ...initial, salary: "4.250,50", variable: "380", start: "2026-03-09", dependents: "2" };
    const written = writeLink(linkFields, form, "pt-BR");
    expect(written).toBe("salary=4250.5&variable=380&start=2026-03-09&dependents=2");
    expect(formFrom(readLink(linkFields, written, "pt-BR"))).toEqual({ ...form, salary: "4250,5" });
  });

  it("ignores values the calculator rejects", () => {
    expect(formFrom(readLink(linkFields, "#salary=-5&dependents=1.5&start=2026-02-30", "en-US"))).toEqual(initial);
  });

  it("only takes whole counts", () => {
    expect(readCount("2", "pt-BR")).toEqual({ value: 2, invalid: false });
    expect(readCount("", "pt-BR")).toEqual({ value: null, invalid: false });
    expect(readCount("1,5", "pt-BR")).toEqual({ value: null, invalid: true });
    expect(readCount("-1", "pt-BR")).toEqual({ value: null, invalid: true });
  });
});
