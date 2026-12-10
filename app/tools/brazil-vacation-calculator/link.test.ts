import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { formFrom, initial, linkFields } from "./link";

describe("vacation pay link", () => {
  it("reads back sold days with the 13th advance", () => {
    const form = { ...initial, salary: "5.400", absences: "7", sold: "8", advance: true, dependents: "1", start: "2027-01-11" };
    const written = writeLink(linkFields, form, "pt-BR");
    expect(written).toBe("salary=5400&variable=&absences=7&sold=8&advance=1&dependents=1&start=2027-01-11");
    expect(formFrom(readLink(linkFields, written, "pt-BR"))).toEqual({ ...form, salary: "5400" });
  });

  it("ignores values the calculator rejects", () => {
    expect(formFrom(readLink(linkFields, "#salary=abc&absences=2.5&sold=-1&advance=yes&start=2027-13-01", "en-US"))).toEqual(initial);
  });
});
