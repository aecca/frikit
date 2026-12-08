import { describe, expect, it } from "vitest";
import { linkFragment, readLink, writeLink } from "~/lib/link-state";
import { linkFields, type LinkValues, linkValues, starting } from "./link";

const between: LinkValues = { ...starting, country: "pe", from: "2026-12-07", to: "2027-01-07", start: "2026-12-07" };

describe("business days link", () => {
  it("writes only the fields of the chosen mode", () => {
    expect(writeLink(linkFields, linkValues(between), "es-419")).toBe(
      "country=pe&mode=between&from=2026-12-07&to=2027-01-07&saturdays=0&optional=0",
    );
    const adding: LinkValues = { ...between, mode: "add", count: "1.500", direction: "before", saturdays: true };
    expect(writeLink(linkFields, linkValues(adding), "es-AR")).toBe(
      "country=pe&mode=add&start=2026-12-07&count=1500&direction=before&saturdays=1&optional=0",
    );
  });

  it("leaves out the optional days where the country has none", () => {
    expect(linkValues({ ...between, country: "cl", optional: true }).optional).toBeUndefined();
  });

  it("reads back what it wrote", () => {
    const adding: LinkValues = { ...between, country: "br", mode: "add", count: "45", direction: "before", optional: true };
    const written = writeLink(linkFields, linkValues(adding), "pt-BR");
    expect(readLink(linkFields, written, "pt-BR")).toEqual(linkValues(adding));
  });

  it("ignores dates and counts the calculator rejects", () => {
    const found = readLink(linkFields, "#country=xx&from=2300-01-01&to=2026-02-30&start=&count=0&direction=later", "es-419");
    expect(found).toEqual({ start: "" });
    expect(readLink(linkFields, "count=2.5", "en-US")).toEqual({});
    expect(readLink(linkFields, "count=20001", "en-US")).toEqual({});
  });

  it("has no fragment while every value is the starting one", () => {
    expect(linkFragment(linkFields, linkValues(between), linkValues(between), "es-419")).toBe("");
    expect(linkFragment(linkFields, linkValues({ ...between, to: "2027-02-01" }), linkValues(between), "es-419")).toBe(
      "#country=pe&mode=between&from=2026-12-07&to=2027-02-01&saturdays=0&optional=0",
    );
  });
});
