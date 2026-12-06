import { describe, expect, it } from "vitest";
import { dayFirstIn, describeTime, isoString, isTimeZone, offsetMinutes, readTime, relativeTime, rfc2822String, unitOf } from "./logic";

const lima = { timeZone: "America/Lima", dayFirst: true };
const newYork = { timeZone: "America/New_York", dayFirst: false };
const utc = { timeZone: "UTC", dayFirst: true };

function msOf(text: string, options = lima) {
  const reading = readTime(text, options);
  return "ms" in reading ? reading.ms : reading.kind;
}

describe("readTime with timestamps", () => {
  it("tells seconds, milliseconds, microseconds and nanoseconds apart by their digits", () => {
    expect(readTime("1765000000", lima)).toEqual({ kind: "timestamp", ms: 1_765_000_000_000, unit: "seconds" });
    expect(readTime("1765000000123", lima)).toEqual({ kind: "timestamp", ms: 1_765_000_000_123, unit: "milliseconds" });
    expect(readTime("1765000000123456", lima)).toEqual({ kind: "timestamp", ms: 1_765_000_000_123, unit: "microseconds" });
    expect(readTime("1765000000123456789", lima)).toEqual({ kind: "timestamp", ms: 1_765_000_000_123, unit: "nanoseconds" });
  });

  it("reads zero, negatives, fractions, spaces and leading zeros", () => {
    expect(readTime("0", lima)).toEqual({ kind: "timestamp", ms: 0, unit: "seconds" });
    expect(readTime("-86400", lima)).toEqual({ kind: "timestamp", ms: -86_400_000, unit: "seconds" });
    expect(readTime("-1.5", lima)).toEqual({ kind: "timestamp", ms: -1500, unit: "seconds" });
    expect(readTime("-1", { ...lima, unit: "nanoseconds" })).toEqual({ kind: "timestamp", ms: -1, unit: "nanoseconds" });
    expect(msOf("1765000000.25")).toBe(1_765_000_000_250);
    expect(msOf("1765000000,5")).toBe(1_765_000_000_500);
    expect(msOf(" 1 765 000 000 ")).toBe(1_765_000_000_000);
    expect(msOf("1_765_000_000")).toBe(1_765_000_000_000);
    expect(msOf("+1765000000")).toBe(1_765_000_000_000);
    expect(readTime("0001765000000", lima)).toMatchObject({ unit: "seconds" });
  });

  it("can be told the unit", () => {
    expect(readTime("1765000000", { ...lima, unit: "milliseconds" })).toEqual({ kind: "timestamp", ms: 1_765_000_000, unit: "milliseconds" });
  });

  it("says when a timestamp is beyond what a date can hold", () => {
    expect(readTime("8640000000000", lima)).toMatchObject({ kind: "timestamp", ms: 8.64e12 });
    expect(readTime("8640000000000000", { ...lima, unit: "milliseconds" })).toMatchObject({ kind: "timestamp" });
    expect(readTime("8640000000000001", { ...lima, unit: "milliseconds" })).toEqual({ kind: "range" });
    expect(readTime("9".repeat(30), lima)).toEqual({ kind: "range" });
  });

  it("is empty for blank text", () => {
    expect(readTime("", lima)).toEqual({ kind: "empty" });
    expect(readTime("   \n", lima)).toEqual({ kind: "empty" });
  });
});

describe("unitOf", () => {
  it("draws the lines at 11, 14 and 17 digits", () => {
    expect(unitOf("99999999999")).toBe("seconds");
    expect(unitOf("100000000000")).toBe("milliseconds");
    expect(unitOf("99999999999999")).toBe("milliseconds");
    expect(unitOf("100000000000000")).toBe("microseconds");
    expect(unitOf("100000000000000000")).toBe("nanoseconds");
  });
});

describe("readTime with dates", () => {
  it("reads ISO 8601 with a zone", () => {
    expect(readTime("2026-12-05T10:30:00Z", lima)).toEqual({ kind: "date", ms: Date.UTC(2026, 11, 5, 10, 30), zoned: true });
    expect(msOf("2026-12-05T10:30:00.123+05:30")).toBe(Date.UTC(2026, 11, 5, 5, 0, 0, 123));
    expect(msOf("2026-12-05T10:30:00-0300")).toBe(Date.UTC(2026, 11, 5, 13, 30));
    expect(msOf("2026-12-05 10:30 UTC")).toBe(Date.UTC(2026, 11, 5, 10, 30));
    expect(msOf("2026-12-05t10:30z")).toBe(Date.UTC(2026, 11, 5, 10, 30));
  });

  it("reads dates without a zone in the person's time zone", () => {
    expect(readTime("2026-12-05 10:30", lima)).toEqual({ kind: "date", ms: Date.UTC(2026, 11, 5, 15, 30), zoned: false });
    expect(msOf("2026-12-05")).toBe(Date.UTC(2026, 11, 5, 5));
    expect(msOf("2026/12/5")).toBe(Date.UTC(2026, 11, 5, 5));
    expect(msOf("2026-12-05", utc)).toBe(Date.UTC(2026, 11, 5));
  });

  it("follows daylight saving time", () => {
    expect(msOf("2026-07-01 12:00", newYork)).toBe(Date.UTC(2026, 6, 1, 16));
    expect(msOf("2026-01-15 12:00", newYork)).toBe(Date.UTC(2026, 0, 15, 17));
    expect(msOf("2026-12-05 12:00", { timeZone: "America/Sao_Paulo", dayFirst: true })).toBe(Date.UTC(2026, 11, 5, 15));
  });

  it("reads day and month in the order of the person's locale", () => {
    expect(msOf("05/12/2026", utc)).toBe(Date.UTC(2026, 11, 5));
    expect(msOf("05/12/2026", { timeZone: "UTC", dayFirst: false })).toBe(Date.UTC(2026, 4, 12));
    expect(msOf("5.12.2026 18:45:10", utc)).toBe(Date.UTC(2026, 11, 5, 18, 45, 10));
    expect(msOf("05-12-2026, 6:45 p. m.", utc)).toBe(Date.UTC(2026, 11, 5, 18, 45));
  });

  it("reads 12-hour clocks", () => {
    expect(msOf("2026-12-05 10:30 pm", utc)).toBe(Date.UTC(2026, 11, 5, 22, 30));
    expect(msOf("2026-12-05 12:00 AM", utc)).toBe(Date.UTC(2026, 11, 5, 0));
    expect(msOf("2026-12-05 12:15 p.m.", utc)).toBe(Date.UTC(2026, 11, 5, 12, 15));
    expect(readTime("2026-12-05 13:00 pm", utc)).toEqual({ kind: "invalid" });
  });

  it("reads RFC 2822 and the browser's own date text", () => {
    expect(msOf("Sat, 05 Dec 2026 10:30:00 -0500")).toBe(Date.UTC(2026, 11, 5, 15, 30));
    expect(msOf("5 Dec 2026 10:30 GMT")).toBe(Date.UTC(2026, 11, 5, 10, 30));
    expect(msOf("Sat, 05 Dec 26 10:30:00 EST")).toBe(Date.UTC(2026, 11, 5, 15, 30));
    expect(msOf("Sat Dec 05 2026 10:30:00 GMT-0500 (hora estándar de Perú)")).toBe(Date.UTC(2026, 11, 5, 15, 30));
  });

  it("checks the calendar", () => {
    expect(msOf("2026-02-28", utc)).toBe(Date.UTC(2026, 1, 28));
    expect(msOf("2024-02-29", utc)).toBe(Date.UTC(2024, 1, 29));
    expect(msOf("2026-04-30", utc)).toBe(Date.UTC(2026, 3, 30));
    for (const text of ["2026-02-29", "2026-04-31", "2026-13-01", "2026-00-10", "2026-12-32", "2026-12-05 24:00", "2026-12-05 10:60"]) {
      expect(readTime(text, utc)).toEqual({ kind: "invalid" });
    }
  });

  it("reads years before 100 as they are", () => {
    expect(msOf("0099-03-01", utc)).toBe(new Date("0099-03-01T00:00:00Z").getTime());
  });

  it("rejects text that is neither", () => {
    for (const text of ["hola", "ontem", "12:30", "2026-12", "1,765,000,000", "2026-12-05 10:30 +25:00", "05 Foo 2026 10:30"]) {
      expect(readTime(text, utc)).toEqual({ kind: "invalid" });
    }
  });
});

describe("dayFirstIn", () => {
  it("knows how each locale writes dates", () => {
    expect(dayFirstIn("es-419")).toBe(true);
    expect(dayFirstIn("pt-BR")).toBe(true);
    expect(dayFirstIn("en-GB")).toBe(true);
    expect(dayFirstIn("en-US")).toBe(false);
  });
});

describe("formats", () => {
  it("writes ISO 8601 in UTC, with milliseconds only when there are some", () => {
    expect(isoString(0)).toBe("1970-01-01T00:00:00Z");
    expect(isoString(1_765_000_000_123)).toBe("2025-12-06T05:46:40.123Z");
    expect(isoString(-1)).toBe("1969-12-31T23:59:59.999Z");
  });

  it("writes RFC 2822 in the chosen time zone", () => {
    expect(rfc2822String(0, "UTC")).toBe("Thu, 01 Jan 1970 00:00:00 +0000");
    expect(rfc2822String(Date.UTC(2026, 11, 5, 15, 30), "America/Lima")).toBe("Sat, 05 Dec 2026 10:30:00 -0500");
    expect(rfc2822String(Date.UTC(2026, 11, 5, 15, 30), "Asia/Kolkata")).toBe("Sat, 05 Dec 2026 21:00:00 +0530");
  });

  it("knows the offset of a zone at a given moment", () => {
    expect(offsetMinutes(Date.UTC(2026, 6, 1), "America/New_York")).toBe(-240);
    expect(offsetMinutes(Date.UTC(2026, 0, 1), "America/New_York")).toBe(-300);
    expect(offsetMinutes(Date.UTC(2026, 0, 1), "Asia/Kathmandu")).toBe(345);
    expect(offsetMinutes(-1500, "UTC")).toBe(0);
  });

  it("checks time zone names", () => {
    expect(isTimeZone("America/Bogota")).toBe(true);
    expect(isTimeZone("Mars/Olympus")).toBe(false);
  });
});

describe("relativeTime", () => {
  const now = Date.UTC(2026, 11, 5, 12);

  it("says how long ago or how far ahead, in each language", () => {
    expect(relativeTime(now - 3 * 86_400_000, now, "es-419")).toBe("hace 3 días");
    expect(relativeTime(now - 3 * 86_400_000, now, "pt-BR")).toBe("há 3 dias");
    expect(relativeTime(now - 3 * 86_400_000, now, "en-US")).toBe("3 days ago");
    expect(relativeTime(now + 2 * 3_600_000, now, "es-419")).toBe("dentro de 2 horas");
    expect(relativeTime(now + 2 * 3_600_000, now, "pt-BR")).toBe("em 2 horas");
    expect(relativeTime(now + 2 * 3_600_000, now, "en-US")).toBe("in 2 hours");
  });

  it("picks the largest unit that fits", () => {
    expect(relativeTime(now, now, "es-419")).toBe("ahora");
    expect(relativeTime(now - 45_000, now, "en-US")).toBe("45 seconds ago");
    expect(relativeTime(now - 86_400_000, now, "es-419")).toBe("ayer");
    expect(relativeTime(now - 90 * 86_400_000, now, "en-US")).toBe("3 months ago");
    expect(relativeTime(0, now, "en-US")).toBe("57 years ago");
    expect(relativeTime(now + 1000 * 365.25 * 86_400_000, now, "en-US")).toBe("in 1,000 years");
  });
});

describe("describeTime", () => {
  it("gives every format of a moment", () => {
    const ms = Date.UTC(2026, 11, 5, 15, 30);
    expect(describeTime(ms, { timeZone: "America/Lima", locale: "es-419", now: ms + 3 * 86_400_000 })).toEqual({
      seconds: 1_796_484_600,
      milliseconds: 1_796_484_600_000,
      iso: "2026-12-05T15:30:00Z",
      rfc2822: "Sat, 05 Dec 2026 10:30:00 -0500",
      local: "sábado, 5 de diciembre de 2026, 10:30:00 a.m.",
      utc: "sábado, 5 de diciembre de 2026, 3:30:00 p.m.",
      offset: "GMT-5",
      relative: "hace 3 días",
    });
  });

  it("writes dates in each language and keeps milliseconds", () => {
    const ms = Date.UTC(2026, 11, 5, 15, 30, 0, 250);
    expect(describeTime(ms, { timeZone: "America/Sao_Paulo", locale: "pt-BR", now: ms })).toMatchObject({
      local: "sábado, 5 de dezembro de 2026 às 12:30:00,250",
      offset: "GMT-3",
      relative: "agora",
    });
    expect(describeTime(ms, { timeZone: "UTC", locale: "en-US", now: ms }).local).toBe("Saturday, December 5, 2026 at 3:30:00.250 PM");
  });

  it("rounds seconds down before 1970", () => {
    expect(describeTime(-1500, { timeZone: "UTC", locale: "en-US", now: 0 })).toMatchObject({ seconds: -2, milliseconds: -1500 });
  });
});
