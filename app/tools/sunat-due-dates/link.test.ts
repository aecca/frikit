import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields } from "./link";
import { periodYears } from "./logic";

describe("sunat link", () => {
  it("reads back the digit, the good taxpayer mark and the year", () => {
    const year = String(periodYears()[0]);
    const written = writeLink(linkFields, { digit: "7", good: false, year }, "es-419");
    expect(written).toBe(`digit=7&good=0&year=${year}`);
    expect(readLink(linkFields, written, "es-419")).toEqual({ digit: "7", good: false, year });
  });

  it("ignores digits and years it does not know", () => {
    expect(readLink(linkFields, "#digit=12&good=2&year=1990", "es-419")).toEqual({});
  });
});
