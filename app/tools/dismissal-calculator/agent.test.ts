import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";
import { settleArgentina, settleUruguay } from "./logic";

const [argentina, uruguay] = agentTools("es");

function run(input: Record<string, unknown>) {
  return argentina.run(input, new AbortController().signal);
}

function runUruguay(input: Record<string, unknown>) {
  return uruguay.run(input, new AbortController().signal);
}

describe("calculate_argentina_settlement", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is a read-only tool that needs the start date and the salary", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["calculate_argentina_settlement", "calculate_uruguay_settlement"]);
    expect(argentina.readOnly).toBe(true);
    expect(argentina.input).toMatchObject({
      type: "object",
      required: ["start", "monthlySalary"],
      properties: { reason: { enum: ["dismissal", "resignation"], default: "dismissal" } },
    });
    expect(argentina.description).toContain("Ley 27.802 in force since 2026-03-06");
    expect(argentina.description).toContain("never below 67% of that pay");
    expect(argentina.description).toContain("14 up to 5 years, 21 up to 10, 28 up to 20, 35 after");
    expect(argentina.description).toContain("months of salary by years of service: 1 up to 5 years, 2 after");
  });

  it("adds severance, notice, the rest of the month and the final pay on a dismissal (LCT arts. 231 to 233 and 245)", () => {
    expect(run({ start: "2019-03-01", end: "2026-04-15", monthlySalary: 1500000, bestSalary: 1600000 })).toEqual({
      start: "2019-03-01",
      end: "2026-04-15",
      reason: "dismissal",
      service: { years: 7, months: 1, days: 15 },
      probation: false,
      severance: { best: 1_600_000, cap: null, floor: 1_072_000, base: 1_600_000, capped: false, floored: false, years: 7, months: 7 },
      items: [
        { concept: "severance", base: 1_600_000, months: 7, amount: 11_200_000 },
        { concept: "notice", base: 1_500_000, months: 2, amount: 3_000_000 },
        { concept: "noticeSac", base: 3_000_000, divisor: 12, amount: 250_000 },
        { concept: "integration", base: 1_500_000, days: 15, periodDays: 30, amount: 750_000 },
        { concept: "integrationSac", base: 750_000, divisor: 12, amount: 62_500 },
        { concept: "workedDays", base: 1_500_000, days: 15, periodDays: 30, amount: 750_000 },
        { concept: "sac", base: 1_500_000, rate: 50, days: 105, periodDays: 181, amount: 435_082.87 },
        { concept: "vacations", base: 1_500_000, divisor: 25, days: 6.04, amount: 362_400 },
      ],
      total: 16_809_982.87,
    });
  });

  it("ends today, and pays only the final pay on a resignation", () => {
    const result = run({ start: "2024-02-01", monthlySalary: 1000000, reason: "resignation", pendingVacationDays: 4 }) as { end: string; severance: null; items: { concept: string }[] };
    expect(result.end).toBe("2026-12-08");
    expect(result.severance).toBeNull();
    expect(result.items.map((item) => item.concept)).toEqual(["workedDays", "sac", "vacations", "pendingVacations"]);
  });

  it("caps the base, but not below 67%, and drops the notice when it was given", () => {
    expect(run({ start: "2019-03-01", end: "2026-04-15", monthlySalary: 1500000, bestSalary: 1600000, agreementCap: 1000000, noticeGiven: true })).toMatchObject({
      severance: { cap: 1_000_000, floor: 1_072_000, base: 1_072_000, capped: true, floored: true },
      items: [{ concept: "severance", amount: 7_504_000 }, { concept: "workedDays" }, { concept: "sac" }, { concept: "vacations" }],
    });
  });

  it("owes no severance in probation, unless the job wasn't registered", () => {
    const input = { start: "2026-07-01", end: "2026-11-20", monthlySalary: 1000000 };
    expect(run(input)).toMatchObject({ probation: true, severance: null, total: 1_274_453.63 });
    expect(run({ ...input, unregistered: true })).toMatchObject({ probation: false, severance: { months: 1 }, total: 3_718_898.07 });
  });

  it("gives what the page shows for the same details", () => {
    const page = settleArgentina({
      reason: "dismissal",
      start: "2004-11-20",
      end: "2026-08-31",
      salary: 2_100_000,
      bestSalary: 2_600_000,
      semesterSalary: 2_350_000,
      cap: 2_500_000,
      noticeGiven: false,
      unregistered: false,
      pendingVacationDays: 3,
    });
    const agent = run({
      start: "2004-11-20",
      end: "2026-08-31",
      monthlySalary: 2100000,
      bestSalary: 2600000,
      bestSemesterSalary: 2350000,
      agreementCap: 2500000,
      pendingVacationDays: 3,
    });
    expect(agent).toMatchObject({ service: page.service, severance: page.severance, items: page.items, total: page.total });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({ monthlySalary: 1000000 })).toEqual({ error: "Send start as a real date written YYYY-MM-DD, like 2026-12-31." });
    expect(run({ start: "2024-03-01" })).toEqual({ error: "Send monthlySalary as a number from 0 to under 1,000,000,000, like 1500000." });
    expect(run({ start: "2024-03-01", end: "2026-03-05", monthlySalary: 1000000 })).toEqual({ error: "Send end from 2026-03-06 on, the exits this tool covers." });
    expect(run({ start: "2026-06-01", end: "2026-05-31", monthlySalary: 1000000 })).toEqual({
      error: "end comes before start: send the first day as start and the last day as end.",
    });
    expect(run({ start: "2024-03-01", monthlySalary: 1000000, reason: "fired" })).toEqual({ error: "Set reason to one of dismissal, resignation, or leave it out." });
    expect(run({ start: "2024-03-01", monthlySalary: 1000000, agreementCap: -1 })).toEqual({
      error: "Send agreementCap as a number from 0 to under 1,000,000,000, like 2500000, or leave it out.",
    });
    expect(run({ start: "2024-03-01", monthlySalary: 1000000, unregistered: "yes" })).toEqual({ error: "Set unregistered to true or false, or leave it out." });
  });
});

describe("calculate_uruguay_settlement", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const resignation = { start: "2024-03-01", end: "2026-09-15", monthlySalary: 45000, reason: "resignation" };

  it("is a read-only tool that needs the start date", () => {
    expect(uruguay.readOnly).toBe(true);
    expect(uruguay.input).toMatchObject({
      type: "object",
      required: ["start"],
      properties: {
        reason: { enum: ["dismissal", "resignation", "misconduct"], default: "dismissal" },
        payKind: { enum: ["monthly", "daily"], default: "monthly" },
        special: { enum: ["none", "illness", "accident", "pregnancy", "harassment"], default: "none" },
        incidences: { enum: ["none", "aguinaldoAndLeave", "all"], default: "all" },
      },
    });
    expect(uruguay.description).toContain("20 days a year, one more for every 4 years of seniority once the worker has 5");
    expect(uruguay.description).toContain("up to 6 months");
    expect(uruguay.description).toContain("25 days for each year, counted back from the last day, with 240 days worked and 2 days for every 25 worked otherwise, up to 150 days");
    expect(uruguay.description).toContain("paid 2 times after a dismissal during an illness and 3 times");
    expect(uruguay.description).toContain("Exits from 2026-01-01 on.");
  });

  it("pays the month, the leave with its salario vacacional and the aguinaldo on a resignation (Ley 12.590, Ley 16.101, Ley 12.840)", () => {
    expect(runUruguay(resignation)).toMatchObject({
      start: "2024-03-01",
      end: "2026-09-15",
      reason: "resignation",
      payKind: "monthly",
      service: { years: 2, months: 6, days: 15 },
      month: { from: "2026-09-01", worked: { months: 0, days: 15 }, jornales: null, amount: 22500 },
      leave: { year: 2026, seniority: 2, entitlement: 20, days: 14.17, leavePay: 21250, netDayPay: 1206, vacationPay: 17085 },
      pendingLeave: { days: 0, total: 0 },
      aguinaldo: { half: "december", year: 2026, from: "2026-06-01", to: "2026-09-15", lost: false, pending: null, previous: null, total: 13125 },
      dismissal: null,
      total: 73960,
    });
  });

  it("adds the dismissal pay, by default with the aguinaldo, leave and salario vacacional shares (Ley 10.489 art. 4)", () => {
    expect(runUruguay({ ...resignation, reason: "dismissal", incidences: "none" })).toMatchObject({
      dismissal: { entitled: true, months: 3, days: 0, years: [], common: 135000, special: { kind: "none", amount: 0 }, total: 135000 },
      total: 208960,
    });
    const shares = runUruguay({ ...resignation, reason: "dismissal" }) as { dismissal: { base: { pay: number; aguinaldo: number; leave: number; vacationPay: number; total: number } } };
    expect(shares.dismissal.base).toMatchObject({ pay: 45000, aguinaldo: 3750, leave: 2500 });
    expect(shares.dismissal.base.vacationPay).toBeGreaterThan(0);
  });

  it("asks about the half not yet due and adds it unless it was paid (Decreto 113/026)", () => {
    const end = { ...resignation, end: "2026-06-10" };
    expect(runUruguay(end)).toMatchObject({
      aguinaldo: { half: "december", amount: 1250, pending: { half: "june", year: 2026, from: "2025-12-01", to: "2026-05-31", payBy: "2026-06-30" }, previous: 22500, total: 23750 },
      total: 62803.33,
    });
    expect(runUruguay({ ...end, aguinaldoPaid: true })).toMatchObject({ aguinaldo: { previous: null, total: 1250 }, total: 40303.33 });
  });

  it("ends today and keeps the leave but not the aguinaldo after notoria mala conducta", () => {
    expect(runUruguay({ start: "2024-02-01", monthlySalary: 45000, reason: "misconduct", aguinaldoPaid: true })).toMatchObject({
      end: "2026-12-08",
      aguinaldo: { half: "june", year: 2027, lost: true, total: 0 },
      dismissal: null,
    });
  });

  it("uses a day worker's days worked, or estimates them from the days a week (MTSS)", () => {
    const dayWorker = { start: "2020-01-01", end: "2026-09-15", payKind: "daily", dailyWage: 1500, daysPerWeek: 5, reason: "resignation" };
    expect(runUruguay(dayWorker)).toMatchObject({
      month: { jornales: 10.8, amount: 16200 },
      leave: { jornales: 183.6, seniority: 6, days: 12.85 },
      aguinaldo: { jornales: 75.6, amount: 9450 },
    });
    expect(runUruguay({ ...dayWorker, monthDays: 11, halfDays: 80, yearDays: 190 })).toMatchObject({
      month: { jornales: 11, amount: 16500 },
      leave: { jornales: 190, days: 13.3, leavePay: 19950 },
      aguinaldo: { jornales: 80, amount: 10000 },
    });
  });

  it("doubles or triples the dismissal pay and adds six months for pregnancy (DL 14.407, Ley 16.074, Ley 11.577)", () => {
    const fired = { start: "2024-03-01", end: "2026-06-15", monthlySalary: 50000, incidences: "none" };
    expect(runUruguay({ ...fired, special: "illness" })).toMatchObject({ dismissal: { common: 150000, special: { times: 2, amount: 150000 }, total: 300000 } });
    expect(runUruguay({ ...fired, special: "accident" })).toMatchObject({ dismissal: { total: 450000 } });
    expect(runUruguay({ ...fired, special: "pregnancy" })).toMatchObject({ dismissal: { special: { kind: "pregnancy", times: 1, months: 6, amount: 300000 } } });
  });

  it("pays a domestic worker from 90 calendar days (Ley 18.065 art. 7)", () => {
    const domestic = { start: "2026-03-18", monthlySalary: 50000, domestic: true, incidences: "none" };
    expect(runUruguay({ ...domestic, end: "2026-06-14" })).toMatchObject({ dismissal: { entitled: false, months: 0, total: 0 } });
    expect(runUruguay({ ...domestic, end: "2026-06-15" })).toMatchObject({ dismissal: { entitled: true, months: 1, total: 50000 } });
  });

  it("gives what the page shows for the same details", () => {
    const page = settleUruguay({
      reason: "dismissal",
      start: "2023-06-01",
      end: "2026-12-05",
      payKind: "daily",
      pay: 1650,
      variable: 120,
      daysPerWeek: 5.5,
      domestic: false,
      special: "harassment",
      incidences: "aguinaldoAndLeave",
      pendingLeaveDays: 4,
      aguinaldoPaid: false,
      children: 2,
      spouse: true,
      monthDays: 3,
      halfDays: null,
      yearDays: 220,
    });
    const agent = runUruguay({
      start: "2023-06-01",
      end: "2026-12-05",
      payKind: "daily",
      dailyWage: 1650,
      variablePay: 120,
      daysPerWeek: 5.5,
      special: "harassment",
      incidences: "aguinaldoAndLeave",
      pendingLeaveDays: 4,
      children: 2,
      spouse: true,
      monthDays: 3,
      yearDays: 220,
    });
    expect(agent).toMatchObject({
      service: page.service,
      month: { amount: page.month.amount },
      leave: { leavePay: page.leave.leavePay, vacationPay: page.leave.vacationPay },
      pendingLeave: page.pendingLeave,
      aguinaldo: { total: page.aguinaldo.amount, pending: page.aguinaldo.pending },
      dismissal: { base: page.dismissal?.base, years: page.dismissal?.years, special: page.dismissal?.special, total: page.dismissal?.total },
      total: page.total,
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(runUruguay({ monthlySalary: 45000 })).toEqual({ error: "Send start as a real date written YYYY-MM-DD, like 2026-12-31." });
    expect(runUruguay({ start: "2024-03-01" })).toEqual({ error: "Send monthlySalary as a number from 0 to under 1,000,000,000, like 45000." });
    expect(runUruguay({ start: "2024-03-01", payKind: "daily", monthlySalary: 45000 })).toEqual({ error: "Send dailyWage as a number from 0 to under 1,000,000,000, like 1500." });
    expect(runUruguay({ start: "2024-03-01", payKind: "daily", dailyWage: 1500, daysPerWeek: 8 })).toEqual({ error: "Send daysPerWeek as a number from 1 to 7, like 6, or leave it out." });
    expect(runUruguay({ start: "2024-03-01", end: "2025-12-31", monthlySalary: 45000 })).toEqual({ error: "Send end from 2026-01-01 on, the exits this tool covers." });
    expect(runUruguay({ start: "2026-06-01", end: "2026-05-31", monthlySalary: 45000 })).toEqual({
      error: "end comes before start: send the first day as start and the last day as end.",
    });
    expect(runUruguay({ start: "2024-03-01", monthlySalary: 45000, reason: "fired" })).toEqual({ error: "Set reason to one of dismissal, resignation, misconduct, or leave it out." });
    expect(runUruguay({ start: "2024-03-01", monthlySalary: 45000, children: 1.5 })).toEqual({ error: "Send children as a whole number from 0 to 99, or leave it out." });
  });
});
