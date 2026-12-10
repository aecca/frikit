import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { formsFrom, linkFields, linkValues, samples } from "./link";

describe("aguinaldo link", () => {
  it("reads back a Mexican aguinaldo with its days and no last day", () => {
    const forms = { ...samples, MX: { ...samples.MX, payBy: "2026-12-19", salary: "15.000,50", days: "20", start: "2026-03-01" } };
    const written = writeLink(linkFields, linkValues("MX", forms, "2026-12-19"), "es-AR");
    expect(written).toBe("country=MX&period=2026-12-19&salary=15000.5&days=20&start=2026-03-01");
    expect(formsFrom(readLink(linkFields, `${written}&end=2026-10-31`, "es-AR"), "MX")).toEqual({ ...forms, MX: { ...forms.MX, salary: "15000,5" } });
  });

  it("reads back an Argentine half-year with both dates and no days", () => {
    const forms = { ...samples, AR: { ...samples.AR, payBy: "2026-06-30", salary: "1200000", end: "2026-04-30" } };
    const written = writeLink(linkFields, linkValues("AR", forms, "2026-06-30"), "en-US");
    expect(written).toBe("country=AR&period=2026-06-30&salary=1200000&start=&end=2026-04-30");
    expect(formsFrom(readLink(linkFields, written, "en-US"), "AR")).toEqual(forms);
  });

  it("reads back a Uruguayan monthly salary without the day worker's fields", () => {
    const forms = { ...samples, UY: { ...samples.UY, payBy: "2026-12-20", salary: "45.000", wage: "1800", start: "2026-08-15" } };
    const written = writeLink(linkFields, linkValues("UY", forms, "2026-12-20"), "es-AR");
    expect(written).toBe("country=UY&period=2026-12-20&kind=monthly&salary=45000&start=2026-08-15&end=");
    expect(formsFrom(readLink(linkFields, written, "es-AR"), "UY")).toEqual({ ...forms, UY: { ...forms.UY, salary: "45000", wage: samples.UY.wage } });
  });

  it("reads back a Uruguayan day worker with the days a week and the days worked", () => {
    const forms = { ...samples, UY: { ...samples.UY, payBy: "2026-06-30", kind: "daily" as const, wage: "1500", perWeek: 6, worked: "130,5", end: "2026-04-30" } };
    const written = writeLink(linkFields, linkValues("UY", forms, "2026-06-30"), "es-AR");
    expect(written).toBe("country=UY&period=2026-06-30&kind=daily&wage=1500&perWeek=6&worked=130.5&start=&end=2026-04-30");
    expect(formsFrom(readLink(linkFields, written, "es-AR"), "UY")).toEqual(forms);
  });

  it("keeps the samples for values the calculator rejects", () => {
    const found = readLink(
      linkFields,
      "#country=BR&period=2026-02-30&kind=weekly&salary=-1&wage=x&perWeek=8&worked=abc&days=abc&start=ayer&end=2026-13-01",
      "en-US",
    );
    expect(found).toEqual({});
    expect(formsFrom(found, "MX")).toEqual(samples);
    expect(formsFrom(found, "UY")).toEqual(samples);
  });
});
