import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";
import { calculateBonus } from "./logic";

const [decimos] = agentTools("es");

function run(input: Record<string, unknown>) {
  return decimos.run(input, new AbortController().signal);
}

describe("calculate_ecuador_decimos", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 9, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is one read-only tool that needs the bonus", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["calculate_ecuador_decimos"]);
    expect(decimos.readOnly).toBe(true);
    expect(decimos.input).toMatchObject({
      type: "object",
      required: ["bonus"],
      properties: {
        bonus: { enum: ["thirteenth", "fourteenth"] },
        region: { enum: ["sierra", "costa"], default: "sierra" },
        mode: { enum: ["accumulated", "monthly"], default: "accumulated" },
        year: { minimum: 2026, maximum: 2027 },
      },
    });
  });

  it("works out the next 13th from the monthly pay", () => {
    expect(run({ bonus: "thirteenth", monthlyPay: 800 })).toEqual({
      bonus: "thirteenth",
      region: null,
      year: 2026,
      periodStart: "2025-12-01",
      periodEnd: "2026-11-30",
      payBy: "2026-12-24",
      from: "2025-12-01",
      to: "2026-11-30",
      worked: true,
      months: 12,
      days: 0,
      leaves: false,
      basicWage: null,
      basicWageDate: null,
      mode: "accumulated",
      amount: 800,
      installments: [{ from: "2025-12-01", to: "2026-11-30", perMonth: 66.67, months: 12, days: 0, amount: 800 }],
      total: 800,
    });
  });

  it("works out the next 14th of the Sierra in one sum and month by month", () => {
    expect(run({ bonus: "fourteenth" })).toMatchObject({ region: "sierra", year: 2027, payBy: "2027-08-15", basicWage: 500, basicWageDate: "2027-08-15", total: 500 });
    expect(run({ bonus: "fourteenth", mode: "monthly" })).toMatchObject({
      basicWage: null,
      installments: [
        { from: "2026-08-01", to: "2026-12-31", perMonth: 40.17, months: 5, days: 0, amount: 200.83 },
        { from: "2027-01-01", to: "2027-07-31", perMonth: 41.67, months: 7, days: 0, amount: 291.67 },
      ],
      total: 492.5,
    });
  });

  it("gives what the page shows for the same details", () => {
    const page = calculateBonus({ bonus: "fourteenth", region: "costa", year: 2026, mode: "accumulated", start: "2025-05-12", end: "2025-12-19", pay: 0 });
    expect(run({ bonus: "fourteenth", region: "costa", year: 2026, start: "2025-05-12", end: "2025-12-19" })).toMatchObject({
      from: page.from,
      to: page.to,
      months: page.time.months,
      days: page.time.days,
      leaves: true,
      basicWage: page.wage,
      basicWageDate: page.paidOn,
      total: page.total,
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({})).toEqual({ error: "Set bonus to one of thirteenth, fourteenth." });
    expect(run({ bonus: "thirteenth" })).toEqual({ error: "Send monthlyPay as a number from 0 to under 1,000,000,000, like 800." });
    expect(run({ bonus: "fourteenth", year: 2025 })).toEqual({ error: "Send year as a whole number from 2026 to 2027, or leave it out." });
    expect(run({ bonus: "fourteenth", region: "oriente" })).toEqual({ error: "Set region to one of sierra, costa, or leave it out." });
    expect(run({ bonus: "fourteenth", start: "2026-10-01", end: "2026-09-30" })).toEqual({
      error: "end comes before start: send the first day as start and the last day as end.",
    });
  });
});
