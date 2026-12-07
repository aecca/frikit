import { describe, expect, test } from "vitest";
import { dayOf } from "../business-days/calendar";
import { nextHoliday, toIcs, yearEntries } from "./logic";

describe("public holidays", () => {
  const peru2026 = yearEntries("pe", 2026, "es");
  const on = (date: string) => peru2026.filter((entry) => entry.date === date);

  test("lists the year's holidays in order, with the days off apart", () => {
    expect(peru2026.map((entry) => entry.date)).toEqual([...peru2026.map((entry) => entry.date)].sort());
    expect(on("2026-12-25")).toEqual([{ day: dayOf(2026, 12, 25), date: "2026-12-25", names: ["Navidad"], kind: "holiday", rest: 3 }]);
    expect(on("2026-07-27")).toMatchObject([{ kind: "optional", names: ["Día no laborable del sector público"] }]);
    expect(peru2026.filter((entry) => entry.kind === "holiday")).toHaveLength(16);
  });

  test("counts the days in a row without work around each date", () => {
    expect(on("2026-01-01")[0].rest).toBe(1);
    expect(on("2026-01-02")[0].rest).toBe(4);
    expect(on("2026-07-28")[0].rest).toBe(2);
    expect(on("2026-07-27")[0].rest).toBe(5);
  });

  test("names holidays in the page's language", () => {
    expect(yearEntries("pe", 2026, "en").find((entry) => entry.date === "2026-08-30")?.names).toEqual(["Saint Rose of Lima"]);
    expect(yearEntries("br", 2026, "pt").find((entry) => entry.date === "2026-04-21")?.names).toEqual(["Tiradentes"]);
  });

  test("finds the next holiday, also across the new year", () => {
    expect(nextHoliday("pe", dayOf(2026, 12, 7), "es")).toMatchObject({ date: "2026-12-08", names: ["Inmaculada Concepción"] });
    expect(nextHoliday("pe", dayOf(2026, 12, 25), "es")).toMatchObject({ date: "2026-12-25" });
    expect(nextHoliday("pe", dayOf(2026, 12, 26), "es")).toMatchObject({ date: "2027-01-01" });
  });

  test("writes a calendar file with whole-day events", () => {
    const entries = peru2026.filter((entry) => entry.date === "2026-12-25" || entry.date === "2026-06-07");
    const ics = toIcs(entries, "Feriados de Perú, 2026", "pe", new Date("2026-12-07T10:20:30.456Z"), (entry) => entry.names.join(", "));
    const lines = ics.split("\r\n");
    expect(ics.endsWith("\r\n")).toBe(true);
    expect(ics.replaceAll("\r\n", "")).not.toContain("\n");
    expect(lines).toContain("X-WR-CALNAME:Feriados de Perú\\, 2026");
    expect(lines).toContain("DTSTART;VALUE=DATE:20261225");
    expect(lines).toContain("DTEND;VALUE=DATE:20261226");
    expect(lines).toContain("DTSTAMP:20261207T102030Z");
    expect(lines).toContain("UID:2026-12-25-holiday-pe@frikit.app");
    expect(lines.filter((line) => line === "BEGIN:VEVENT")).toHaveLength(2);
  });

  test("folds long lines without splitting letters", () => {
    const entry = { ...peru2026[0], names: ["Día ".repeat(40)] };
    const ics = toIcs([entry], "x", "pe", new Date(0), (item) => item.names[0]);
    const lines = ics.split("\r\n").filter(Boolean);
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    const summary = ics.split("\r\n").reduce((text, line) => (line.startsWith(" ") ? `${text}${line.slice(1)}` : `${text}\n${line}`), "");
    expect(summary).toContain(`SUMMARY:${"Día ".repeat(40)}`);
  });
});
