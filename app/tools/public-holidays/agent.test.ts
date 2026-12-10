import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";
import { yearEntries } from "./logic";

function run(input: Record<string, unknown>, lang: "es" | "pt" | "en" = "es") {
  return agentTools(lang)[0].run(input, new AbortController().signal);
}

describe("list_public_holidays", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12));
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["es-PE", "en-US"]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("is one read-only tool with the countries and years the page offers", () => {
    const [holidays] = agentTools("es");
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["list_public_holidays"]);
    expect(holidays.readOnly).toBe(true);
    expect(holidays.input).toMatchObject({
      type: "object",
      properties: { country: { enum: ["ar", "br", "cl", "co", "ec", "mx", "pe", "uy"] }, year: { enum: [2025, 2026, 2027] } },
    });
    expect(holidays.description).toContain("2025 to 2026 for ar and 2025 to 2027 for br, cl, co, ec, mx, pe, and uy");
  });

  it("lists this year's holidays apart from the optional days off, named in the page's language", () => {
    const result = run({}) as { holidays: unknown[]; optionalDaysOff: unknown[] };
    expect(result).toMatchObject({
      country: "pe",
      year: 2026,
      next: { date: "2026-12-08", names: ["Inmaculada Concepción"], daysLeft: 0 },
      source: "https://www.gob.pe/feriados",
    });
    expect(result.holidays).toHaveLength(16);
    expect(result.holidays).toContainEqual({ date: "2026-12-25", names: ["Navidad"], daysOffInARow: 3 });
    expect(result.optionalDaysOff).toContainEqual({ date: "2026-07-27", names: ["Día no laborable del sector público"], daysOffInARow: 5 });
  });

  it("gives what the page shows for another country, year and language", () => {
    const entries = yearEntries("br", 2027, "pt");
    const result = run({ country: "br", year: 2027 }, "pt") as { holidays: { date: string; names: string[] }[] };
    expect(result.holidays.map((holiday) => holiday.date)).toEqual(entries.filter((entry) => entry.kind === "holiday").map((entry) => entry.date));
    expect(result.holidays).toContainEqual(expect.objectContaining({ date: "2027-04-21", names: ["Tiradentes"] }));
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({ country: "us" })).toEqual({ error: "Set country to one of ar, br, cl, co, ec, mx, pe, uy, or leave it out." });
    expect(run({ country: "ar", year: 2027 })).toEqual({ error: "Set year to one of 2025, 2026, or leave it out." });
    expect(run({ year: "2026" })).toEqual({ error: "Set year to one of 2025, 2026, 2027, or leave it out." });
  });
});
