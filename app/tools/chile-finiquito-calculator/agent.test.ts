import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";
import { settle } from "./logic";

const [finiquito] = agentTools("es");

function run(input: Record<string, unknown>) {
  return finiquito.run(input, new AbortController().signal);
}

describe("calculate_chile_finiquito", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is one read-only tool that needs the start date and the salary", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["calculate_chile_finiquito"]);
    expect(finiquito.readOnly).toBe(true);
    expect(finiquito.input).toMatchObject({
      type: "object",
      required: ["start", "salary"],
      properties: { cause: { enum: ["needs", "term", "misconduct", "resignation"], default: "needs" } },
    });
    expect(finiquito.description).toContain("capped at 90 UF");
  });

  it("pays notice, years of service and feriado on a dismissal for the company's needs", () => {
    expect(run({ start: "2019-04-01", end: "2026-11-30", salary: 1200000, otherMonthlyPay: 300000 })).toEqual({
      start: "2019-04-01",
      end: "2026-11-30",
      service: { years: 7, months: 7, days: 29 },
      uf: 41439.89,
      cap: 3729590,
      indemnityBase: 1500000,
      capped: false,
      yearsOfServicePay: { years: 8, amount: 12000000 },
      surcharge: { rate: 0, amount: 0 },
      noticePay: 1500000,
      vacation: { yearlyDays: 15, proportionalDays: 9.96, pendingDays: 0, calendarDays: 14.96, amount: 598333 },
      unpaidWages: { days: 0, amount: 0 },
      total: 14098333,
    });
  });

  it("ends today and takes the UF of the month before when they are left out", () => {
    expect(run({ start: "2026-01-05", salary: 1000000, cause: "resignation" })).toMatchObject({ end: "2026-12-08", uf: 41439.89, noticePay: 0 });
    expect(run({ start: "2010-01-04", end: "2026-12-04", salary: 5000000, uf: 40000 })).toMatchObject({
      cap: 3600000,
      indemnityBase: 3600000,
      capped: true,
      yearsOfServicePay: { years: 11, amount: 39600000 },
    });
  });

  it("adds the art. 168 surcharge when a court finds the dismissal unjustified", () => {
    expect(run({ start: "2019-04-01", end: "2026-11-30", salary: 1500000, cause: "misconduct", courtFoundUnjustified: true, noPlausibleMotive: true })).toMatchObject({
      noticePay: 1500000,
      yearsOfServicePay: { years: 8, amount: 12000000 },
      surcharge: { rate: 100, amount: 12000000 },
    });
    expect(run({ start: "2019-04-01", end: "2026-11-30", salary: 1500000, noticeGiven: true })).toMatchObject({ noticePay: 0 });
  });

  it("gives what the page shows for the same details", () => {
    const page = settle({
      start: "2016-08-22",
      end: "2026-12-18",
      salary: 1350000,
      extras: 210000,
      cause: "term",
      unjustified: true,
      implausible: false,
      noticeGiven: false,
      unpaidDays: 18,
      vacationDays: 12.5,
      southern: true,
      uf: 41439.89,
    });
    const agent = run({
      start: "2016-08-22",
      end: "2026-12-18",
      salary: 1350000,
      otherMonthlyPay: 210000,
      cause: "term",
      courtFoundUnjustified: true,
      unpaidDays: 18,
      pendingVacationDays: 12.5,
      southernZone: true,
    });
    expect(agent).toMatchObject({
      yearsOfServicePay: { years: page.severance.years, amount: page.severance.amount },
      surcharge: page.surcharge,
      noticePay: page.notice,
      vacation: { calendarDays: page.vacation.calendar, amount: page.vacation.amount },
      total: page.total,
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({ salary: 1000000 })).toEqual({ error: "Send start as a real date written YYYY-MM-DD, like 2026-12-31." });
    expect(run({ start: "2024-03-01" })).toEqual({ error: "Send salary as a number from 0 to under 1,000,000,000, like 1000000." });
    expect(run({ start: "2026-06-01", end: "2026-05-31", salary: 1000000 })).toEqual({
      error: "end comes before start: send the first day as start and the last day as end.",
    });
    expect(run({ start: "2024-03-01", salary: 1000000, cause: "fired" })).toEqual({
      error: "Set cause to one of needs, term, misconduct, resignation, or leave it out.",
    });
    expect(run({ start: "2024-03-01", salary: 1000000, cause: "resignation", courtFoundUnjustified: true })).toEqual({
      error: "courtFoundUnjustified is only for a dismissal: leave it out for a resignation.",
    });
    expect(run({ start: "2024-03-01", salary: 1000000, noPlausibleMotive: true })).toEqual({
      error: "noPlausibleMotive is only for misconduct with courtFoundUnjustified set to true.",
    });
    expect(run({ start: "2024-03-01", salary: 1000000, uf: -1 })).toEqual({
      error: "Send uf as a number from 0 to under 1,000,000,000, like 41439.89, or leave it out.",
    });
  });
});
