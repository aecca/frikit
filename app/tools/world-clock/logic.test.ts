import { describe, expect, it } from "vitest";
import { buildMeetingSummary, inspectZoneAt, worldCities } from "./logic";

describe("world-clock timezone meeting planner logic", () => {
  it("resolves exact local times, offsets, and working hours across LATAM and Europe", () => {
    // 15:00 UTC on 2026-06-15 => Lima (UTC-5) = 10:00, Madrid (CEST UTC+2) = 17:00
    const instant = new Date("2026-06-15T15:00:00Z");
    const lima = inspectZoneAt(instant, "America/Lima", "2026-06-15");
    const madrid = inspectZoneAt(instant, "Europe/Madrid", "2026-06-15");
    expect(lima.hour).toBe(10);
    expect(lima.isWorkHour).toBe(true);
    expect(madrid.hour).toBe(17);
    expect(madrid.isWorkHour).toBe(true);

    const summary = buildMeetingSummary(worldCities.slice(0, 3), "2026-06-15", 15, 0);
    expect(summary).toContain("Lima: 10:00");
    expect(summary).toContain("Bogotá");
  });
});
