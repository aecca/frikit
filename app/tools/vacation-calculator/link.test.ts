import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { formsFrom, linkFields, linkValues, samples, yearFrom } from "./link";

describe("vacation link", () => {
  it("reads back vacations in Argentina", () => {
    const forms = { ...samples, AR: { salary: "1.500.000,50", week: 6 as const } };
    const written = writeLink(linkFields, linkValues("AR", "2019-03-01", 2026, forms), "es-AR");
    expect(written).toBe("country=AR&start=2019-03-01&year=2026&salary=1500000.5&week=6");
    const found = readLink(linkFields, written, "es-AR");
    expect(found).toMatchObject({ country: "AR", start: "2019-03-01" });
    expect(yearFrom(found)).toBe(2026);
    expect(formsFrom(found, "AR")).toEqual({ ...samples, AR: { salary: "1500000,5", week: 6 } });
  });

  it("reads back vacations in Mexico", () => {
    const forms = { ...samples, MX: { salary: "18,500.50", rate: "50" } };
    const written = writeLink(linkFields, linkValues("MX", "2023-03-15", 2027, forms), "en-US");
    expect(written).toBe("country=MX&start=2023-03-15&year=2027&salary=18500.5&rate=50");
    const found = readLink(linkFields, written, "en-US");
    expect(yearFrom(found)).toBe(2027);
    expect(formsFrom(found, "MX")).toEqual({ ...samples, MX: { salary: "18500.5", rate: "50" } });
  });

  it("reads back a monthly salary in Uruguay, with children and a spouse", () => {
    const forms = { ...samples, UY: { ...samples.UY, salary: "62.500,75", children: "2", spouse: true } };
    const written = writeLink(linkFields, linkValues("UY", "2020-02-01", 2025, forms), "es-UY");
    expect(written).toBe("country=UY&start=2020-02-01&year=2025&kind=monthly&salary=62500.75&children=2&spouse=1");
    const found = readLink(linkFields, written, "es-UY");
    expect(yearFrom(found)).toBe(2025);
    expect(formsFrom(found, "UY")).toEqual({ ...samples, UY: { ...samples.UY, salary: "62500,75", children: "2", spouse: true } });
  });

  it("reads back a day worker in Uruguay, with or without the days worked", () => {
    const forms = { ...samples, UY: { ...samples.UY, kind: "daily" as const, wage: "1500", perWeek: 3, worked: "140,5" } };
    const written = writeLink(linkFields, linkValues("UY", "2022-01-01", 2026, forms), "es-UY");
    expect(written).toBe("country=UY&start=2022-01-01&year=2026&kind=daily&wage=1500&perWeek=3&worked=140.5&children=0&spouse=0");
    expect(formsFrom(readLink(linkFields, written, "es-UY"), "UY")).toEqual(forms);
    const estimated = { ...samples, UY: { ...samples.UY, kind: "daily" as const } };
    expect(writeLink(linkFields, linkValues("UY", "2022-01-01", 2026, estimated), "es-UY")).toBe(
      "country=UY&start=2022-01-01&year=2026&kind=daily&wage=2000&perWeek=5&worked=&children=0&spouse=0",
    );
  });

  it("keeps the other country's sample and starts with an empty date", () => {
    expect(writeLink(linkFields, linkValues("MX", "", 2026, samples), "en-US")).toBe("country=MX&start=&year=2026&salary=15000&rate=25");
    expect(formsFrom({}, "AR")).toEqual(samples);
    expect(yearFrom({})).toBeNull();
  });

  it("ignores values the calculator rejects", () => {
    expect(readLink(linkFields, "#country=BR&start=2026-02-31&year=26&salary=-5&week=7&rate=abc", "en-US")).toEqual({});
    expect(readLink(linkFields, "#kind=weekly&wage=x&perWeek=8&worked=-1&children=abc&spouse=yes", "en-US")).toEqual({});
  });
});
