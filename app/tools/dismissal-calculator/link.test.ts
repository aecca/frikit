import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { formsFrom, linkFields, linkValues, samples } from "./link";

const today = "2026-12-09";

const hidden = { registration: false, aguinaldo: false };

describe("dismissal link", () => {
  it("reads back an Argentine dismissal", () => {
    const form = {
      ...samples.AR,
      start: "2026-07-01",
      end: "2026-11-20",
      salary: "1.500.000,50",
      best: "1.600.000",
      semester: "1.550.000",
      cap: "2.000.000",
      unregistered: true,
      pendingDays: "3,5",
    };
    const written = writeLink(linkFields, linkValues("AR", { ...samples, AR: form }, today, { ...hidden, registration: true }), "es-AR");
    expect(written).toBe(
      "country=AR&reason=dismissal&start=2026-07-01&end=2026-11-20&salary=1500000.5&best=1600000&semester=1550000&cap=2000000&notice=0&unregistered=1&pending=3.5",
    );
    const found = readLink(linkFields, written, "es-AR");
    expect(formsFrom(found, "AR")).toEqual({
      ...samples,
      AR: { ...form, salary: "1500000,5", best: "1600000", semester: "1550000", cap: "2000000", pendingDays: "3,5" },
    });
    expect(formsFrom(readLink(linkFields, written, "en-US"), "AR").AR.salary).toBe("1500000.5");
  });

  it("leaves out what an Argentine resignation or the dates don't ask", () => {
    const form = { ...samples.AR, reason: "resignation" as const, best: "2000000", cap: "900000", noticeGiven: true, unregistered: true };
    const written = writeLink(linkFields, linkValues("AR", { ...samples, AR: form }, today, hidden), "en-US");
    expect(written).toBe(`country=AR&reason=resignation&start=&end=${today}&salary=1500000&semester=&pending=`);
  });

  it("reads back a Uruguayan day worker's dismissal", () => {
    const form = {
      ...samples.UY,
      start: "2023-06-01",
      end: "2026-06-10",
      payKind: "daily" as const,
      wage: "1.650,5",
      daysPerWeek: "5,5",
      variable: "120",
      domestic: true,
      special: "pregnancy" as const,
      incidences: "aguinaldoAndLeave" as const,
      pendingDays: "4",
      children: "2",
      spouse: true,
      aguinaldoPaid: true,
      monthDays: "8",
      halfDays: "",
      yearDays: "110",
    };
    const written = writeLink(linkFields, linkValues("UY", { ...samples, UY: form }, today, { ...hidden, aguinaldo: true }), "es-UY");
    expect(written).toBe(
      "country=UY&reason=dismissal&start=2023-06-01&end=2026-06-10&kind=daily&wage=1650.5&week=5.5&variable=120&domestic=1&special=pregnancy&incidences=aguinaldoAndLeave&pending=4&children=2&spouse=1&paid=1&month=8&half=&year=110",
    );
    expect(formsFrom(readLink(linkFields, written, "es-UY"), "UY")).toEqual({ ...samples, UY: { ...form, wage: "1650,5" } });
  });

  it("leaves out what a Uruguayan monthly resignation doesn't ask", () => {
    const form = { ...samples.UY, reason: "resignation" as const, wage: "2000", daysPerWeek: "5", domestic: true, special: "illness" as const, monthDays: "10", aguinaldoPaid: true };
    const written = writeLink(linkFields, linkValues("UY", { ...samples, UY: form }, today, hidden), "en-US");
    expect(written).toBe(`country=UY&reason=resignation&start=&end=${today}&kind=monthly&salary=45000&variable=&pending=&children=&spouse=0`);
  });

  it("writes nothing new for the samples", () => {
    for (const country of ["AR", "UY"] as const) {
      const ended = { ...samples, [country]: { ...samples[country], end: today } };
      expect(writeLink(linkFields, linkValues(country, samples, today, hidden), "en-US")).toBe(writeLink(linkFields, linkValues(country, ended, today, hidden), "en-US"));
    }
  });

  it("ignores values the calculator rejects", () => {
    expect(formsFrom(readLink(linkFields, "#country=BR&reason=fired&salary=-100&best=abc&end=2026-02-31&notice=2", "en-US"), "AR")).toEqual(samples);
    expect(formsFrom(readLink(linkFields, "#country=AR&reason=misconduct", "en-US"), "AR")).toEqual(samples);
    expect(formsFrom(readLink(linkFields, "#country=UY&kind=weekly&special=war&incidences=some&children=1.5&paid=yes", "en-US"), "UY")).toEqual(samples);
  });
});
