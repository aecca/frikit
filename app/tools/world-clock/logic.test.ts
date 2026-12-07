import { describe, expect, it } from "vitest";
import {
  addDays,
  cityName,
  columnAt,
  countryOf,
  flagOf,
  hourColumns,
  invitation,
  meetingIcs,
  rowCells,
  searchZones,
  sharedHours,
  utcLabel,
  wallTime,
  zonedInstant,
  zoneKey,
  zoneOptions,
} from "./logic";

const at = (year: number, month: number, day: number, hour: number, minute = 0) => Date.UTC(year, month - 1, day, hour, minute);

describe("world-clock times", () => {
  it("reads the local date, time and offset of any zone", () => {
    const instant = at(2026, 12, 11, 1);
    expect(wallTime(instant, "America/Lima")).toEqual({ date: "2026-12-10", hour: 20, minute: 0, offset: -300 });
    expect(wallTime(instant, "Europe/Madrid")).toEqual({ date: "2026-12-11", hour: 2, minute: 0, offset: 60 });
    expect(wallTime(instant, "Asia/Kolkata")).toEqual({ date: "2026-12-11", hour: 6, minute: 30, offset: 330 });
    expect(wallTime(instant, "Asia/Kathmandu")).toEqual({ date: "2026-12-11", hour: 6, minute: 45, offset: 345 });
    expect(wallTime(instant, "Pacific/Chatham")).toEqual({ date: "2026-12-11", hour: 14, minute: 45, offset: 825 });
    expect(wallTime(at(2026, 3, 8, 6, 59), "America/New_York")).toMatchObject({ hour: 1, minute: 59, offset: -300 });
    expect(wallTime(at(2026, 3, 8, 7), "America/New_York")).toMatchObject({ hour: 3, minute: 0, offset: -240 });
  });

  it("turns a local time into an instant across daylight saving changes", () => {
    expect(zonedInstant("2026-12-10", 20, 0, "America/Lima")).toBe(at(2026, 12, 11, 1));
    expect(zonedInstant("2026-03-08", 2, 30, "America/New_York")).toBe(at(2026, 3, 8, 7, 30));
    expect(zonedInstant("2026-11-01", 1, 30, "America/New_York")).toBe(at(2026, 11, 1, 5, 30));
    expect(zonedInstant("2026-09-06", 0, 0, "America/Santiago")).toBe(at(2026, 9, 6, 4));
  });

  it("gives the reference city every hour of its own day, 23 or 25 when the clock changes", () => {
    const lima = hourColumns("2026-12-10", "America/Lima");
    expect(lima).toHaveLength(24);
    expect(lima[0]).toBe(at(2026, 12, 10, 5));
    expect(hourColumns("2026-03-08", "America/New_York")).toHaveLength(23);
    expect(hourColumns("2026-11-01", "America/New_York")).toHaveLength(25);
    const spring = hourColumns("2026-09-06", "America/Santiago");
    expect(spring).toHaveLength(23);
    expect(spring[0]).toBe(at(2026, 9, 6, 4));
    expect(hourColumns("2026-04-04", "America/Santiago")).toHaveLength(25);
    expect(columnAt(lima, at(2026, 12, 11, 1, 15))).toBe(20);
    expect(columnAt(lima, at(2026, 12, 10, 4, 59))).toBe(-1);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("shows each city on its own local day and finds the shared work hours", () => {
    const columns = hourColumns("2026-12-10", "America/Lima");
    const lima = rowCells(columns, "America/Lima", "2026-12-10");
    const madrid = rowCells(columns, "Europe/Madrid", "2026-12-10");
    const tokyo = rowCells(columns, "Asia/Tokyo", "2026-12-10");
    expect(lima.every((cell) => cell.shift === 0)).toBe(true);
    expect(madrid[0]).toMatchObject({ hour: 6, shift: 0 });
    expect(madrid[18]).toMatchObject({ hour: 0, shift: 1 });
    expect(tokyo[0]).toMatchObject({ hour: 14, shift: 0 });
    expect(tokyo[10]).toMatchObject({ hour: 0, shift: 1 });
    const shared = sharedHours([lima, madrid]);
    expect(shared.flatMap((value, index) => (value ? [index] : []))).toEqual([9, 10, 11]);
  });

  it("labels offsets and flags", () => {
    expect(utcLabel(-300)).toBe("UTC−5");
    expect(utcLabel(330)).toBe("UTC+5:30");
    expect(utcLabel(825)).toBe("UTC+13:45");
    expect(utcLabel(0)).toBe("UTC");
    expect(flagOf("PE")).toBe("🇵🇪");
    expect(flagOf(null)).toBe("");
  });
});

describe("world-clock invitation", () => {
  const places = [
    { zone: "America/Lima", label: "Lima", country: "PE" },
    { zone: "Europe/Madrid", label: "Madrid", country: "ES" },
  ];

  it("writes the date and time of the meeting in each city", () => {
    expect(invitation(places, at(2026, 12, 11, 1), 60, "es-PE")).toBe(
      "🇵🇪 Lima: jue, 10 dic. 2026, 20:00–21:00 (UTC−5)\n🇪🇸 Madrid: vie, 11 dic. 2026, 02:00–03:00 (UTC+1)",
    );
    expect(invitation(places.slice(1), at(2026, 12, 10, 22, 30), 60, "es-PE")).toBe("🇪🇸 Madrid: jue, 10 dic. 2026, 23:30–00:30 (vie, 11 dic.) (UTC+1)");
  });

  it("exports an RFC 5545 event in UTC with escaped and folded text", () => {
    const description = invitation(places, at(2026, 12, 11, 1), 90, "es-PE");
    const ics = meetingIcs({ start: at(2026, 12, 11, 1), minutes: 90, title: "Reunión; equipo, Lima", description, uid: "abc@frikit.app", stamp: at(2026, 12, 7, 14, 30) });
    const lines = ics.split("\r\n");
    expect(ics.endsWith("\r\n")).toBe(true);
    expect(lines.every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
    const unfolded = ics.replace(/\r\n /g, "").split("\r\n");
    expect(unfolded).toEqual([
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//frikit//world-clock//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      "UID:abc@frikit.app",
      "DTSTAMP:20261207T143000Z",
      "DTSTART:20261211T010000Z",
      "DTEND:20261211T023000Z",
      "SUMMARY:Reunión\\; equipo\\, Lima",
      "DESCRIPTION:🇵🇪 Lima: jue\\, 10 dic. 2026\\, 20:00–21:30 (UTC−5)\\n🇪🇸 Madrid: vie\\, 11 dic. 2026\\, 02:00–03:30 (UTC+1)",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ]);
  });
});

describe("world-clock zone search", () => {
  const spanish = zoneOptions("es", "es-PE");

  it("offers every time zone the browser knows", () => {
    expect(spanish).toHaveLength(Intl.supportedValuesOf("timeZone").length);
    expect(new Set(spanish.map((option) => zoneKey(option.zone))).size).toBe(spanish.length);
  });

  it("finds zones by city or country in the user's language, without accents", () => {
    const first = (query: string, options = spanish) => searchZones(options, query)[0];
    expect(first("nueva york")?.option).toMatchObject({ city: "Nueva York", country: "US" });
    expect(first("miami")).toMatchObject({ alias: "Miami", option: { city: "Nueva York" } });
    expect(first("peru")?.option).toMatchObject({ city: "Lima", countryName: "Perú" });
    expect(first("sao paulo")?.option.city).toBe("São Paulo");
    expect(first("argentina")?.option).toMatchObject({ city: "Buenos Aires", country: "AR" });
    expect(first("calcuta")?.option).toMatchObject({ city: "Calcuta", country: "IN" });
    expect(first("kolkata")?.option.city).toBe("Calcuta");
    expect(first("rosario")?.option.city).toBe("Córdoba");
    expect(first("cdmx")).toMatchObject({ alias: "CDMX", option: { city: "Ciudad de México" } });
    expect(first("santiago de chile")).toMatchObject({ alias: null, option: { city: "Santiago", country: "CL" } });
    expect(first("lima, peru")?.option.city).toBe("Lima");
    expect(first("valparaiso chile")).toMatchObject({ alias: "Valparaíso", option: { city: "Santiago" } });
    expect(first("san jose costa rica")).toMatchObject({ alias: "San José", option: { country: "CR" } });
    expect(first("santiago republica dominicana")).toMatchObject({ alias: "Santiago de los Caballeros", option: { country: "DO" } });
    expect(searchZones(spanish, "santiago peru")).toEqual([]);
    expect(first("brasil")).toMatchObject({ alias: null, option: { city: "São Paulo" } });
    expect(first("canada")?.option.city).toBe("Toronto");
    expect(first("australia")?.option.city).toBe("Sídney");
    expect(first("india")?.option.city).toBe("Calcuta");
    expect(first("spain", zoneOptions("en", "en-US"))?.option.city).toBe("Madrid");
    expect(first("nova york", zoneOptions("pt", "pt-BR"))?.option.city).toBe("Nova York");
    expect(first("new york", zoneOptions("en", "en-US"))?.option.city).toBe("New York");
    expect(searchZones(spanish, "mexico").map((match) => match.option.city).slice(0, 2)).toEqual(["Ciudad de México", "Cancún"]);
    expect(searchZones(spanish, "xyzzy")).toEqual([]);
    expect(searchZones(spanish, " ")).toEqual([]);
  });

  it("names legacy and current zone ids the same way", () => {
    expect(cityName("Asia/Calcutta", "es")).toBe("Calcuta");
    expect(cityName("America/Argentina/Buenos_Aires", "pt")).toBe("Buenos Aires");
    expect(countryOf("America/Buenos_Aires")).toBe("AR");
    expect(zoneKey("Asia/Calcutta")).toBe(zoneKey("Asia/Kolkata"));
  });
});
