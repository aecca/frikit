import { describe, expect, it } from "vitest";
import {
  addMonths,
  easterSunday,
  isoDate,
  juneSolstice,
  nextMonday,
  nthWeekday,
  parseIsoDate,
  weekdayOf,
  weekdays,
} from "./calendar";
import {
  addBusinessDays,
  countBetween,
  countryFromLanguages,
  fallbackCountry,
  isVerified,
  readCount,
  readDate,
  verifiedYears,
} from "./logic";

function day(text: string) {
  const value = parseIsoDate(text);
  if (value === null) throw new Error(`Bad date ${text}`);
  return value;
}

const weekdaysOnly = { saturdays: false, optional: false };

describe("calendar", () => {
  it("reads and writes ISO dates, and rejects days that don't exist", () => {
    expect(isoDate(day("2026-12-04"))).toBe("2026-12-04");
    expect(parseIsoDate("2024-02-29")).not.toBeNull();
    expect(parseIsoDate("2025-02-29")).toBeNull();
    expect(parseIsoDate("2025-13-01")).toBeNull();
    expect(parseIsoDate("4/12/2026")).toBeNull();
  });

  it("knows the day of the week", () => {
    expect(weekdayOf(day("1970-01-01"))).toBe(weekdays.thursday);
    expect(weekdayOf(day("2026-12-04"))).toBe(weekdays.friday);
    expect(weekdayOf(day("1900-01-01"))).toBe(weekdays.monday);
  });

  it("finds Easter Sunday", () => {
    expect(isoDate(easterSunday(2008))).toBe("2008-03-23");
    expect(isoDate(easterSunday(2025))).toBe("2025-04-20");
    expect(isoDate(easterSunday(2026))).toBe("2026-04-05");
    expect(isoDate(easterSunday(2027))).toBe("2027-03-28");
    expect(isoDate(easterSunday(2038))).toBe("2038-04-25");
  });

  it("finds the nth weekday of a month and the next Monday", () => {
    expect(isoDate(nthWeekday(2026, 2, weekdays.monday, 1))).toBe("2026-02-02");
    expect(isoDate(nthWeekday(2027, 11, weekdays.monday, 3))).toBe("2027-11-15");
    expect(isoDate(nextMonday(day("2026-03-19")))).toBe("2026-03-23");
    expect(isoDate(nextMonday(day("2025-01-06")))).toBe("2025-01-06");
    expect(isoDate(nextMonday(day("2025-06-29")))).toBe("2025-06-30");
  });

  it("adds months without spilling into the next one", () => {
    expect(isoDate(addMonths(day("2026-01-31"), 1))).toBe("2026-02-28");
    expect(isoDate(addMonths(day("2028-01-31"), 1))).toBe("2028-02-29");
    expect(isoDate(addMonths(day("2026-12-04"), 1))).toBe("2027-01-04");
  });

  it("places the June solstice within minutes", () => {
    const published = { 2024: "2024-06-20T20:51Z", 2025: "2025-06-21T02:42Z", 2026: "2026-06-21T08:24Z" };
    for (const [year, instant] of Object.entries(published)) {
      expect(Math.abs(juneSolstice(Number(year)).getTime() - Date.parse(instant))).toBeLessThan(3 * 60_000);
    }
  });
});

describe("countBetween", () => {
  it("counts both dates and leaves out weekends and holidays", () => {
    const result = countBetween("pe", day("2025-12-01"), day("2025-12-31"), weekdaysOnly);
    expect(result.total).toBe(31);
    expect(result.weekend).toBe(8);
    expect(result.skipped.map((entry) => isoDate(entry.day))).toEqual(["2025-12-08", "2025-12-09", "2025-12-25"]);
    expect(result.businessDays).toBe(20);
  });

  it("counts Saturdays as business days when asked", () => {
    const result = countBetween("pe", day("2025-12-01"), day("2025-12-31"), { saturdays: true, optional: false });
    expect(result.weekend).toBe(4);
    expect(result.businessDays).toBe(24);
  });

  it("only lists holidays that took a business day away", () => {
    const sunday = countBetween("pe", day("2026-11-01"), day("2026-11-01"), weekdaysOnly);
    expect(sunday.businessDays).toBe(0);
    expect(sunday.weekend).toBe(1);
    expect(sunday.skipped).toEqual([]);
    const saturday = countBetween("pe", day("2025-11-01"), day("2025-11-01"), { saturdays: true, optional: false });
    expect(saturday.skipped.map((entry) => entry.kind)).toEqual(["holiday"]);
  });

  it("skips optional days only when asked, and never twice", () => {
    const options = { saturdays: false, optional: true };
    expect(countBetween("pe", day("2025-12-22"), day("2025-12-26"), weekdaysOnly).businessDays).toBe(4);
    expect(countBetween("pe", day("2025-12-22"), day("2025-12-26"), options).businessDays).toBe(3);
    const malvinas = countBetween("ar", day("2026-04-02"), day("2026-04-02"), options);
    expect(malvinas.skipped).toHaveLength(1);
    expect(malvinas.skipped[0].kind).toBe("holiday");
  });

  it("gives the same answer with the dates in either order", () => {
    const forward = countBetween("co", day("2026-01-01"), day("2026-12-31"), weekdaysOnly);
    const backward = countBetween("co", day("2026-12-31"), day("2026-01-01"), weekdaysOnly);
    expect(backward).toEqual(forward);
    expect(forward.businessDays).toBe(261 - 19);
  });

  it("counts a shared Monday once", () => {
    const result = countBetween("co", day("2025-06-30"), day("2025-06-30"), weekdaysOnly);
    expect(result.businessDays).toBe(0);
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped[0].holidays).toHaveLength(2);
  });
});

describe("addBusinessDays", () => {
  it("starts counting on the next day", () => {
    const result = addBusinessDays("pe", day("2026-12-04"), 10, "after", weekdaysOnly);
    expect(isoDate(result.day)).toBe("2026-12-22");
    expect(result.total).toBe(18);
    expect(result.weekend).toBe(6);
    expect(result.skipped.map((entry) => isoDate(entry.day))).toEqual(["2026-12-08", "2026-12-09"]);
  });

  it("goes back in time too", () => {
    const result = addBusinessDays("mx", day("2026-11-18"), 3, "before", weekdaysOnly);
    expect(isoDate(result.day)).toBe("2026-11-12");
    expect(result.weekend).toBe(2);
    expect(result.skipped.map((entry) => isoDate(entry.day))).toEqual(["2026-11-16"]);
  });

  it("lands on the next business day when the start is a Friday", () => {
    expect(isoDate(addBusinessDays("br", day("2026-12-04"), 1, "after", weekdaysOnly).day)).toBe("2026-12-07");
    expect(
      isoDate(addBusinessDays("br", day("2026-12-04"), 1, "after", { saturdays: true, optional: false }).day),
    ).toBe("2026-12-05");
  });

  it("agrees with countBetween", () => {
    const start = day("2026-01-01");
    const result = addBusinessDays("ec", start, 100, "after", weekdaysOnly);
    expect(countBetween("ec", start + 1, result.day, weekdaysOnly).businessDays).toBe(100);
  });
});

describe("reading the fields", () => {
  it("accepts dates between 1900 and 2199", () => {
    expect(readDate("")).toBe("empty");
    expect(readDate("2026-12-04")).toBe(day("2026-12-04"));
    expect(readDate("2026-02-30")).toBe("invalid");
    expect(readDate("1899-12-31")).toBe("invalid");
    expect(readDate("2200-01-01")).toBe("invalid");
  });

  it("accepts whole numbers of days", () => {
    expect(readCount("", "es-PE")).toBe("empty");
    expect(readCount("15", "es-PE")).toBe(15);
    expect(readCount("1.000", "es-AR")).toBe(1000);
    expect(readCount("0", "es-PE")).toBe("invalid");
    expect(readCount("2,5", "es-PE")).toBe("invalid");
    expect(readCount("20001", "en-US")).toBe("invalid");
    expect(readCount("diez", "es-PE")).toBe("invalid");
  });
});

describe("verified years", () => {
  it("says which years were checked against official sources", () => {
    expect(verifiedYears("pe")).toEqual([2025, 2026, 2027]);
    expect(verifiedYears("ar")).toEqual([2025, 2026]);
    expect(isVerified("pe", day("2025-01-01"), day("2027-12-31"))).toBe(true);
    expect(isVerified("pe", day("2024-12-31"), day("2025-01-02"))).toBe(false);
    expect(isVerified("ar", day("2027-01-04"), day("2026-12-28"))).toBe(false);
  });
});

describe("country from the browser", () => {
  it("uses the first supported region", () => {
    expect(countryFromLanguages(["es-PE", "es"], "es")).toBe("pe");
    expect(countryFromLanguages(["en-US", "es-CO"], "es")).toBe("co");
    expect(countryFromLanguages(["pt-BR"], "pt")).toBe("br");
    expect(countryFromLanguages(["es-MX"], "en")).toBe("mx");
    expect(countryFromLanguages(["es-ar"], "es")).toBe("ar");
  });

  it("falls back by language", () => {
    expect(countryFromLanguages(["es-419", "es"], "es")).toBe("pe");
    expect(countryFromLanguages(["pt-PT"], "pt")).toBe("br");
    expect(countryFromLanguages(["en-US"], "en")).toBe("pe");
    expect(countryFromLanguages(["not a tag"], "pt")).toBe("br");
    expect(fallbackCountry("es")).toBe("pe");
  });
});
