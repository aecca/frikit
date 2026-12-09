import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";

const [schedule] = agentTools("es");

function run(input: Record<string, unknown>) {
  return schedule.run(input, new AbortController().signal);
}

describe("list_sunat_due_dates", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is one read-only tool with the years the page offers", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["list_sunat_due_dates"]);
    expect(schedule.readOnly).toBe(true);
    expect(schedule.input).toMatchObject({ type: "object", properties: { lastDigit: { minimum: 0, maximum: 9 }, year: { enum: [2026, 2027] } } });
  });

  it("lists the published schedule of a RUC's last digit and the next return", () => {
    const result = run({ lastDigit: 0 }) as { dueDates: unknown[] };
    expect(result).toMatchObject({
      lastDigit: 0,
      goodTaxpayer: false,
      year: 2026,
      official: true,
      source: "https://www.sunat.gob.pe/orientacion/cronogramas/2026/cObligacionMensual2026.html",
      next: { period: "2026-11", returnDue: "2026-12-17", registersDue: "2026-12-16", daysLeft: 9, registersDaysLeft: 8 },
    });
    expect(result.dueDates).toHaveLength(12);
    expect(result.dueDates[0]).toEqual({ period: "2026-01", returnDue: "2026-02-16", registersDue: "2026-02-13" });
    expect(result.dueDates[11]).toEqual({ period: "2026-12", returnDue: "2027-01-18", registersDue: "2027-01-15" });
  });

  it("gives Buenos Contribuyentes their own day and works out years SUNAT hasn't published", () => {
    expect(run({ goodTaxpayer: true, lastDigit: 4 })).toMatchObject({
      lastDigit: null,
      goodTaxpayer: true,
      next: { period: "2026-11", returnDue: "2026-12-28", registersDue: "2026-12-24" },
    });
    expect(run({ lastDigit: 3, year: 2027 })).toMatchObject({
      year: 2027,
      official: false,
      source: "https://www.sunat.gob.pe/legislacion/superin/2022/281-2022.pdf",
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({})).toEqual({ error: "Send lastDigit, the last digit of the RUC from 0 to 9, or set goodTaxpayer to true." });
    expect(run({ lastDigit: 12 })).toEqual({ error: "Send lastDigit as a whole number from 0 to 9." });
    expect(run({ lastDigit: "7" })).toEqual({ error: "Send lastDigit as a whole number from 0 to 9." });
    expect(run({ lastDigit: 7, year: 2025 })).toEqual({ error: "Set year to one of 2026, 2027, or leave it out." });
  });
});
