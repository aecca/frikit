import { describe, expect, it } from "vitest";
import { calendarDays, elapsed, type FiniquitoInput, settle, surchargeRate, ufOn, yearlyVacation } from "./logic";

const base: FiniquitoInput = {
  start: "2019-04-01",
  end: "2026-11-30",
  salary: 1200000,
  extras: 300000,
  cause: "needs",
  unjustified: false,
  implausible: false,
  noticeGiven: false,
  unpaidDays: 0,
  vacationDays: 0,
  southern: false,
  uf: 41439.89,
};

describe("rules", () => {
  it("counts months and days like the Dirección del Trabajo", () => {
    expect(elapsed("2021-03-15", "2021-11-17")).toEqual({ years: 0, months: 8, days: 2 });
    expect(elapsed("2019-04-01", "2026-11-30")).toEqual({ years: 7, months: 7, days: 29 });
    expect(elapsed("2025-03-15", "2026-03-15")).toEqual({ years: 1, months: 0, days: 0 });
    expect(elapsed("2026-03-15", "2026-03-15")).toEqual({ years: 0, months: 0, days: 0 });
  });

  it("turns the DT example into 14.08 calendar days: 10.08 working days from 18 November 2021", () => {
    expect(calendarDays("2021-11-17", 10 + 2 / 24)).toBeCloseTo(14 + 2 / 24, 10);
  });

  it("skips Saturdays, Sundays and holidays (art. 69), like 8 December", () => {
    expect(calendarDays("2026-11-30", 9 + 23 / 24)).toBeCloseTo(14 + 23 / 24, 10);
    expect(calendarDays("2026-11-30", 5)).toBe(7);
    expect(calendarDays("2026-12-04", 5)).toBe(10);
    expect(calendarDays("2026-12-04", 0)).toBe(0);
  });

  it("gives 15 days a year, 20 in the far south, and a progressive day every 3 years after 10 (arts. 67 and 68)", () => {
    expect([0, 10, 12, 13, 15, 16, 19].map((years) => yearlyVacation(years, false))).toEqual([15, 15, 15, 16, 16, 17, 18]);
    expect(yearlyVacation(13, true)).toBe(21);
  });

  it("uses the art. 168 surcharges", () => {
    expect([surchargeRate("needs", false), surchargeRate("term", false), surchargeRate("misconduct", false), surchargeRate("misconduct", true)]).toEqual([30, 50, 80, 100]);
  });

  it("defaults to the UF of the last day of the month before the payment", () => {
    expect(ufOn("2026-12-09")).toBe(41439.89);
    expect(ufOn("2027-01-15")).toBe(41678.5);
  });
});

describe("settling", () => {
  it("pays notice, years of service and feriado on a dismissal for the company's needs (arts. 161, 162 and 163)", () => {
    const result = settle(base);
    expect(result.service).toEqual({ years: 7, months: 7, days: 29 });
    expect(result.base).toBe(1500000);
    expect(result.capped).toBe(false);
    expect(result.severance).toEqual({ years: 8, amount: 12000000, short: false });
    expect(result.notice).toBe(1500000);
    expect(result.vacation).toEqual({ yearly: 15, proportional: 9.96, pending: 0, calendar: 14.96, amount: 598333 });
    expect(result.total).toBe(12000000 + 1500000 + 598333);
  });

  it("counts a fraction of more than 6 months as a year, and 6 months or less as nothing", () => {
    expect(settle({ ...base, end: "2026-10-02" }).severance.years).toBe(8);
    expect(settle({ ...base, end: "2026-10-01" }).severance.years).toBe(7);
  });

  it("caps the base at 90 UF and the years at 11 (arts. 163 and 172)", () => {
    const result = settle({ ...base, start: "2010-01-04", end: "2026-12-04", salary: 5000000, extras: 0 });
    expect(result.cap).toBe(3729590);
    expect(result).toMatchObject({ base: 3729590, capped: true, notice: 3729590 });
    expect(result.severance).toEqual({ years: 11, amount: 41025490, short: false });
  });

  it("has no 11-year limit for workers hired before 14 August 1981 (transitional art. 7)", () => {
    expect(settle({ ...base, start: "1980-03-01" }).severance.years).toBe(47);
  });

  it("pays no notice when it was given, and no years of service before a year", () => {
    expect(settle({ ...base, noticeGiven: true }).notice).toBe(0);
    const short = settle({ ...base, start: "2026-03-01" });
    expect(short.severance).toEqual({ years: 0, amount: 0, short: true });
    expect(short.notice).toBe(1500000);
  });

  it("adds the surcharge only to the years of service when a court finds the dismissal unjustified (art. 168)", () => {
    expect(settle({ ...base, unjustified: true }).surcharge).toEqual({ rate: 30, amount: 3600000 });
    const term = settle({ ...base, cause: "term", unjustified: true });
    expect(term).toMatchObject({ notice: 1500000, severance: { years: 8, amount: 12000000 }, surcharge: { rate: 50, amount: 6000000 } });
    expect(settle({ ...base, cause: "misconduct", unjustified: true }).surcharge).toEqual({ rate: 80, amount: 9600000 });
    expect(settle({ ...base, cause: "misconduct", unjustified: true, implausible: true }).surcharge).toEqual({ rate: 100, amount: 12000000 });
  });

  it("pays only the feriado and unpaid days on a resignation or an upheld dismissal", () => {
    const result = settle({ ...base, cause: "resignation", unpaidDays: 10, vacationDays: 5 });
    expect(result).toMatchObject({ notice: 0, severance: { amount: 0 }, surcharge: { amount: 0 }, unpaid: { days: 10, amount: 500000 } });
    expect(result.vacation).toMatchObject({ proportional: 9.96, pending: 5 });
    expect(settle({ ...base, cause: "misconduct" }).total).toBe(598333);
  });

  it("gives 20 days a year in Magallanes, Aysén and Palena", () => {
    expect(settle({ ...base, southern: true }).vacation).toMatchObject({ yearly: 20, proportional: 13.28 });
  });
});
