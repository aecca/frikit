import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields, shownYear } from "./link";
import { yearsOf } from "./logic";

describe("public holidays link", () => {
  it("reads back the country and the year", () => {
    const written = writeLink(linkFields, { country: "cl", year: "2027" }, "es-419");
    expect(written).toBe("country=cl&year=2027");
    expect(readLink(linkFields, written, "es-419")).toEqual({ country: "cl", year: "2027" });
  });

  it("ignores countries and years it does not know", () => {
    expect(readLink(linkFields, "#country=us&year=1999", "en-US")).toEqual({});
  });

  it("shows the linked year only where the country has it", () => {
    const last = yearsOf("ar").at(-1);
    expect(shownYear("pe", 2027, 2026)).toBe(2027);
    expect(shownYear("pe", null, 2026)).toBe(2026);
    expect(shownYear("ar", 2099, 2026)).toBe(2026);
    expect(shownYear("ar", 2099, 2099)).toBe(last);
  });
});
