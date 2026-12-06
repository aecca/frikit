import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";

const [convert] = agentTools("es");

function run(input: Record<string, unknown>, tool = convert) {
  return tool.run(input, new AbortController().signal) as Record<string, unknown>;
}

describe("convert_timestamp", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.UTC(2026, 11, 8, 15, 30));
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["es-PE", "en-US"]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("is one read-only tool with a schema", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["convert_timestamp"]);
    expect(convert.readOnly).toBe(true);
    expect(convert.input).toMatchObject({ type: "object", required: ["value"] });
  });

  it("turns a timestamp into every date format, in the page's language", () => {
    expect(run({ value: 1_796_484_600, timeZone: "America/Lima" })).toEqual({
      readAs: "seconds",
      seconds: 1_796_484_600,
      milliseconds: 1_796_484_600_000,
      iso: "2026-12-05T15:30:00Z",
      rfc2822: "Sat, 05 Dec 2026 10:30:00 -0500",
      local: "sábado, 5 de diciembre de 2026, 10:30:00 a. m.",
      utc: "sábado, 5 de diciembre de 2026, 3:30:00 p. m.",
      offset: "GMT-5",
      relative: "hace 3 días",
      timeZone: "America/Lima",
    });
    const [english] = agentTools("en");
    expect(run({ value: "1796484600000", timeZone: "UTC" }, english)).toMatchObject({
      readAs: "milliseconds",
      local: "Saturday, December 5, 2026 at 3:30:00 PM",
      relative: "3 days ago",
    });
    const [portuguese] = agentTools("pt");
    expect(run({ value: "1796484600", timeZone: "America/Sao_Paulo" }, portuguese)).toMatchObject({ relative: "há 3 dias" });
  });

  it("turns a date into a timestamp, reading it in the time zone", () => {
    expect(run({ value: "2026-12-05 10:30", timeZone: "America/Bogota" })).toMatchObject({
      readAs: "date",
      seconds: 1_796_484_600,
      iso: "2026-12-05T15:30:00Z",
    });
    expect(run({ value: "05/12/2026", timeZone: "UTC" })).toMatchObject({ iso: "2026-12-05T00:00:00Z" });
    expect(run({ value: "2026-12-05T10:30:00Z" })).toMatchObject({ seconds: 1_796_466_600 });
  });

  it("uses the unit it is told", () => {
    expect(run({ value: 1_796_484_600, unit: "milliseconds", timeZone: "UTC" })).toMatchObject({
      readAs: "milliseconds",
      iso: "1970-01-21T19:01:24.600Z",
    });
  });

  it("explains bad input instead of failing", () => {
    expect(run({}).error).toContain("value");
    expect(run({ value: "  " }).error).toContain("value");
    expect(run({ value: Number.NaN }).error).toContain("value");
    expect(run({ value: "mañana" }).error).toContain("2026-12-05");
    expect(run({ value: "9".repeat(30) }).error).toContain("too far");
    expect(run({ value: 1, unit: "days" }).error).toContain("milliseconds");
    expect(run({ value: 1, timeZone: "Lima" }).error).toContain("America/Bogota");
  });
});
