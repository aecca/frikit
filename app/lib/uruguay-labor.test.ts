import { describe, expect, it } from "vitest";
import {
  aguinaldo,
  calendarSpan,
  dismissal,
  type DismissalInput,
  dismissalYears,
  leave,
  leaveDaysFor,
  type Pay,
  periodAt,
  periodOf,
  serviceOf,
  type SettlementInput,
  settle,
  upcomingPeriod,
} from "./uruguay-labor";
import { bpcOn, fonasaRate, type Household, noDependents, payroll } from "./uruguay-payroll";

const date = "2026-12-09";

const monthly = (salary: number, variable = 0): Pay => ({ kind: "monthly", salary, variable });

const daily = (wage: number, daysPerWeek: number, variable = 0): Pay => ({ kind: "daily", wage, variable, daysPerWeek });

const family = (changes: Partial<Household>): Household => ({ ...noDependents, ...changes });

describe("BPC", () => {
  it("uses the value of each year's decree", () => {
    expect(bpcOn("2025-12-31")).toBe(6576);
    expect(bpcOn("2026-01-01")).toBe(6864);
    expect(bpcOn("2026-12-09")).toBe(6864);
  });
});

describe("payroll", () => {
  it("takes 15% to BPS, 4.5% to FONASA and 0.1% to the FRL above 2.5 BPC, with no IRPF below 7 BPC", () => {
    const result = payroll({ ...noDependents, gross: 30000, date });
    expect(result.pension).toEqual({ base: 30000, rate: 15, cap: 288836, amount: 4500 });
    expect(result.fonasa).toEqual({ base: 30000, rate: 4.5, amount: 1350 });
    expect(result.frl).toEqual({ base: 30000, rate: 0.1, amount: 30 });
    expect(result.irpf.tax).toBe(0);
    expect(result.irpf.amount).toBe(0);
    expect(result.net).toBe(24120);
  });

  it("charges 3% of FONASA up to 2.5 BPC and 2% more for a spouse (Ley 18.211 arts. 61 and 66)", () => {
    const result = payroll({ ...family({ spouse: true }), gross: 15000, date });
    expect(result.fonasa.rate).toBe(5);
    expect(result.fonasa.amount).toBe(750);
    expect(result.net).toBe(11985);
    expect(fonasaRate(17160, noDependents, date)).toBe(3);
    expect(fonasaRate(17160.01, noDependents, date)).toBe(4.5);
    expect(fonasaRate(17160.01, family({ children: 1 }), date)).toBe(6);
    expect(fonasaRate(17160.01, family({ disabledChildren: 1, spouse: true }), date)).toBe(8);
    expect(fonasaRate(17160.01, family({ spouse: true }), date)).toBe(6.5);
  });

  it("adds 6% above 10 BPC, applies the scale and takes off 14% of the deductions (Decreto 148/007 art. 63)", () => {
    const result = payroll({ ...noDependents, gross: 100000, date });
    expect(result.irpf.increase).toEqual({ rate: 6, amount: 6000 });
    expect(result.irpf.base).toBe(106000);
    expect(result.irpf.brackets).toEqual([
      { from: 0, to: 48048, rate: 0, taxed: 48048, tax: 0 },
      { from: 48048, to: 68640, rate: 10, taxed: 20592, tax: 2059.2 },
      { from: 68640, to: 102960, rate: 15, taxed: 34320, tax: 5148 },
      { from: 102960, to: 205920, rate: 24, taxed: 3040, tax: 729.6 },
    ]);
    expect(result.irpf.tax).toBe(7936.8);
    expect(result.irpf.deductions).toEqual({ contributions: 19600, children: 0, other: 0, total: 19600, rate: 14, amount: 2744 });
    expect(result.irpf.amount).toBe(5192.8);
    expect(result.net).toBe(75207.2);
  });

  it("deducts 20 BPC a year per child and a twelfth of it each month (Título 7 art. 49)", () => {
    const result = payroll({ ...family({ children: 2, spouse: true }), gross: 100000, date });
    expect(result.fonasa.amount).toBe(8000);
    expect(result.irpf.deductions.children).toBe(22880);
    expect(result.irpf.deductions.amount).toBe(6437.2);
    expect(result.irpf.amount).toBe(1499.6);
    expect(result.net).toBe(75400.4);
    expect(payroll({ ...family({ disabledChildren: 1, childShare: 50 }), gross: 100000, date }).irpf.deductions.children).toBe(11440);
  });

  it("caps the retirement contribution and uses 8% for the deductions above 15 BPC", () => {
    const result = payroll({ ...noDependents, gross: 400000, date });
    expect(result.pension.amount).toBe(43325.4);
    expect(result.irpf.base).toBe(424000);
    expect(result.irpf.tax).toBe(88053.6);
    expect(result.irpf.deductions.rate).toBe(8);
    expect(result.irpf.deductions.amount).toBe(4938.03);
    expect(result.irpf.amount).toBe(83115.57);
    expect(result.net).toBe(255159.03);
  });

  it("adds the 6% only when the pay goes over 10 BPC", () => {
    expect(payroll({ ...noDependents, gross: 68640, date }).irpf.increase.amount).toBe(0);
    expect(payroll({ ...noDependents, gross: 68640.01, date }).irpf.increase.amount).toBe(4118.4);
    expect(payroll({ ...noDependents, gross: 102960, date }).irpf.deductions.rate).toBe(14);
    expect(payroll({ ...noDependents, gross: 102960.01, date }).irpf.deductions.rate).toBe(8);
  });
});

describe("aguinaldo periods", () => {
  it("splits the year at 1 June and 1 December and pays by the dates of Decreto 113/026", () => {
    expect(periodOf("december", 2026)).toEqual({ half: "december", year: 2026, from: "2026-06-01", to: "2026-11-30", payBy: "2026-12-20" });
    expect(periodOf("june", 2026)).toEqual({ half: "june", year: 2026, from: "2025-12-01", to: "2026-05-31", payBy: "2026-06-30" });
  });

  it("finds the period a day belongs to and the next one to be paid", () => {
    expect(periodAt("2026-03-10")).toMatchObject({ half: "june", year: 2026 });
    expect(periodAt("2026-06-01")).toMatchObject({ half: "december", year: 2026 });
    expect(periodAt("2026-12-05")).toMatchObject({ half: "june", year: 2027, from: "2026-12-01" });
    expect(upcomingPeriod("2026-06-30")).toMatchObject({ half: "june", year: 2026 });
    expect(upcomingPeriod("2026-07-01")).toMatchObject({ half: "december", year: 2026 });
    expect(upcomingPeriod("2026-12-09")).toMatchObject({ half: "december", year: 2026 });
    expect(upcomingPeriod("2026-12-21")).toMatchObject({ half: "june", year: 2027 });
  });
});

describe("aguinaldo", () => {
  const december = periodOf("december", 2026);

  it("pays a twelfth of what was earned in the half (Ley 12.840 art. 2)", () => {
    const result = aguinaldo({ period: december, pay: monthly(40000, 5000), start: "2020-01-01", end: null });
    expect(result.worked).toEqual({ months: 6, days: 0 });
    expect(result.earned).toBe(270000);
    expect(result.amount).toBe(22500);
  });

  it("counts whole months and loose days in thirtieths for whoever starts or leaves mid-half", () => {
    const started = aguinaldo({ period: december, pay: monthly(40000, 5000), start: "2026-08-15", end: null });
    expect(started.worked).toEqual({ months: 3, days: 17 });
    expect(started.earned).toBe(160500);
    expect(started.amount).toBe(13375);
    const left = aguinaldo({ period: periodOf("june", 2026), pay: monthly(45000), start: "2024-01-01", end: "2026-03-10" });
    expect(left).toMatchObject({ from: "2025-12-01", to: "2026-03-10", worked: { months: 3, days: 10 }, earned: 150000, amount: 12500 });
  });

  it("uses the days worked of a day worker, or estimates them with 4.32 weeks a month", () => {
    expect(aguinaldo({ period: december, pay: daily(1500, 5, 100), start: "2020-01-01", end: null, days: 130 })).toMatchObject({ jornales: 130, earned: 208000, amount: 17333.33 });
    expect(aguinaldo({ period: december, pay: daily(1000, 5), start: "2020-01-01", end: null })).toMatchObject({ jornales: 129.6, earned: 129600, amount: 10800 });
  });

  it("pays nothing for a half that ended before the job started", () => {
    expect(aguinaldo({ period: periodOf("june", 2026), pay: monthly(45000), start: "2026-07-01", end: null }).amount).toBe(0);
  });
});

describe("annual leave", () => {
  it("adds a day for every four years from the fifth year (Ley 12.590 art. 2, MTSS)", () => {
    expect([0, 4, 5, 7, 8, 11, 12, 16, 20].map((years) => leaveDaysFor(years).total)).toEqual([20, 20, 21, 21, 22, 22, 23, 24, 25]);
  });

  it("follows the MTSS example of a worker who joined in May 1993", () => {
    const leaveOf = (year: number) => leave({ pay: monthly(30000), start: "1993-05-10", year, end: null, household: noDependents, date }).days;
    expect([leaveOf(1997), leaveOf(1998), leaveOf(2001), leaveOf(2002)]).toEqual([20, 21, 22, 22]);
  });

  it("gives a share of the 20 days for the part of the year worked (art. 4)", () => {
    const result = leave({ pay: monthly(36000), start: "2026-03-15", year: 2026, end: null, household: noDependents, date });
    expect(result.worked).toEqual({ months: 9, days: 17 });
    expect(result.days).toBe(15.94);
    expect(result.dayPay).toBe(1200);
    expect(result.leavePay).toBe(19133.33);
  });

  it("pays the salario vacacional on the leave day less contributions and IRPF (Ley 16.101 art. 4, Decreto 615/989 art. 3)", () => {
    const result = leave({ pay: monthly(36000), start: "2020-02-01", year: 2025, end: null, household: noDependents, date });
    expect(result.seniority).toBe(5);
    expect(result.days).toBe(21);
    expect(result.leavePay).toBe(25200);
    expect(result.discount.rate).toBe(19.6);
    expect(result.netDayPay).toBe(964.8);
    expect(result.vacationPay).toBe(20260.8);
    expect(result.total).toBe(45460.8);
  });

  it("counts 20 days over 300 days worked for a day worker (MTSS)", () => {
    const estimated = leave({ pay: daily(1500, 5), start: "2022-01-01", year: 2025, end: null, household: noDependents, date });
    expect(estimated).toMatchObject({ jornales: 259.2, days: 17.28, dayPay: 1500, leavePay: 25920, netDayPay: 1206, vacationPay: 20839.68 });
    expect(leave({ pay: daily(1500, 6), start: "2022-01-01", year: 2025, end: null, days: 330, household: noDependents, date }).days).toBe(20);
  });

  it("stops counting on the day the job ends", () => {
    const result = leave({ pay: monthly(60000), start: "2015-01-01", year: 2026, end: "2026-06-30", household: noDependents, date });
    expect(result.entitlement.total).toBe(22);
    expect(result.days).toBe(11);
    expect(result.leavePay).toBe(22000);
  });
});

describe("counting time", () => {
  it("counts service with the last day included", () => {
    expect(serviceOf("2024-03-01", "2026-06-15")).toEqual({ years: 2, months: 3, days: 15 });
    expect(serviceOf("2025-01-01", "2025-12-31")).toEqual({ years: 1, months: 0, days: 0 });
    expect(serviceOf("2026-06-10", "2026-06-01")).toEqual({ years: 0, months: 0, days: 0 });
  });

  it("counts calendar months and carries thirty loose days into a month", () => {
    expect(calendarSpan("2026-01-01", "2026-09-15")).toEqual({ months: 8, days: 15 });
    expect(calendarSpan("2026-02-01", "2026-02-28")).toEqual({ months: 1, days: 0 });
    expect(calendarSpan("2026-01-02", "2026-01-31")).toEqual({ months: 1, days: 0 });
  });

  it("splits a day worker's service into years counted back from the dismissal (Ley 12.597 art. 1)", () => {
    expect(dismissalYears("2025-05-31", "2026-05-31")).toEqual([
      { from: "2025-06-01", to: "2026-05-31", full: true },
      { from: "2025-05-31", to: "2025-05-31", full: false },
    ]);
  });
});

describe("dismissal", () => {
  const base: DismissalInput = {
    pay: monthly(50000),
    start: "2024-03-01",
    end: "2026-06-15",
    domestic: false,
    incidences: "none",
    special: "none",
    household: noDependents,
    date,
  };

  it("pays a month for each year or part of a year, up to six (Ley 10.489 art. 4)", () => {
    expect(dismissal(base)).toMatchObject({ months: 3, common: 150000, total: 150000 });
    expect(dismissal({ ...base, start: "2010-01-01" }).months).toBe(6);
    expect(dismissal({ ...base, start: "2026-06-01", end: "2026-06-14" }).months).toBe(1);
  });

  it("adds the aguinaldo, leave and salario vacacional shares to the month when asked (MTSS)", () => {
    const result = dismissal({ ...base, incidences: "all" });
    expect(result.base).toEqual({ pay: 50000, aguinaldo: 4166.67, leave: 2777.78, vacationPay: 2233.34, total: 59177.79 });
    expect(result.common).toBe(177533.37);
    expect(dismissal({ ...base, incidences: "aguinaldoAndLeave" }).base.total).toBe(56944.45);
  });

  it("doubles it for illness, triples it after a work accident and adds six months for pregnancy or harassment", () => {
    expect(dismissal({ ...base, special: "illness" }).total).toBe(300000);
    expect(dismissal({ ...base, special: "accident" }).total).toBe(450000);
    expect(dismissal({ ...base, special: "pregnancy" }).special).toEqual({ kind: "pregnancy", times: 1, months: 6, amount: 300000 });
    expect(dismissal({ ...base, special: "harassment" }).total).toBe(450000);
  });

  it("pays a day worker 25 days for a year of 240 days and 2 for every 25 otherwise (Ley 10.570, Ley 12.597)", () => {
    const result = dismissal({ ...base, pay: daily(1500, 5), start: "2023-06-01", end: "2026-05-31", yearDays: [250, 180, 90] });
    expect(result.years.map((year) => year.pay)).toEqual([25, 14.4, 7.2]);
    expect(result.days).toBe(46.6);
    expect(result.common).toBe(69900);
  });

  it("counts the oldest part of a year at 2 for every 25 even under 100 days (Ley 12.597 art. 3)", () => {
    const result = dismissal({ ...base, pay: daily(1500, 5), start: "2025-01-15", end: "2026-05-31", yearDays: [200, 80] });
    expect(result.years).toEqual([
      { from: "2025-06-01", to: "2026-05-31", full: true, jornales: 200, pay: 16 },
      { from: "2025-01-15", to: "2025-05-31", full: false, jornales: 80, pay: 6.4 },
    ]);
    expect(result.common).toBe(33600);
  });

  it("needs more than 100 days in some year and stops at 150 days", () => {
    const short = { ...base, pay: daily(1500, 5), start: "2026-01-01", end: "2026-05-31" };
    expect(dismissal({ ...short, yearDays: [100] })).toMatchObject({ entitled: false, common: 0 });
    expect(dismissal({ ...short, yearDays: [101] })).toMatchObject({ entitled: true, days: 8.08, common: 12120 });
    expect(dismissal({ ...base, pay: daily(1500, 6), start: "2015-01-01", end: "2026-12-31" })).toMatchObject({ days: 150, common: 225000 });
  });

  it("pays a domestic worker, monthly or daily, from 90 calendar days in the job (Ley 18.065 art. 7)", () => {
    const domestic = { ...base, domestic: true, start: "2026-03-18" };
    expect(dismissal({ ...domestic, end: "2026-06-14" })).toMatchObject({ calendarDays: 89, entitled: false, months: 0, total: 0 });
    expect(dismissal({ ...domestic, end: "2026-06-15" })).toMatchObject({ calendarDays: 90, entitled: true, months: 1, total: 50000 });
    expect(dismissal({ ...domestic, end: "2026-06-14", special: "pregnancy" }).total).toBe(300000);
    expect(dismissal({ ...base, start: "2026-03-18", end: "2026-06-14" }).months).toBe(1);
    const dayWorker = { ...domestic, pay: daily(1500, 6), end: "2026-06-14", yearDays: [76] };
    expect(dismissal(dayWorker)).toMatchObject({ entitled: false, common: 0 });
    expect(dismissal({ ...dayWorker, end: "2026-06-15" })).toMatchObject({ entitled: true, days: 6.08, common: 9120 });
    expect(dismissal({ ...dayWorker, domestic: false, end: "2026-06-15" })).toMatchObject({ entitled: false, common: 0 });
  });

  it("measures a day worker's incidences in days and a month as 25 days", () => {
    const result = dismissal({ ...base, pay: daily(1500, 5), start: "2023-06-01", end: "2026-05-31", yearDays: [250, 250, 250], incidences: "all", special: "pregnancy" });
    expect(result.base).toEqual({ pay: 1500, aguinaldo: 125, leave: 100, vacationPay: 80.4, total: 1805.4 });
    expect(result.common).toBe(135405);
    expect(result.special.amount).toBe(270810);
  });
});

describe("settlement", () => {
  const base: SettlementInput = {
    pay: monthly(45000),
    start: "2024-03-01",
    end: "2026-09-15",
    reason: "resignation",
    domestic: false,
    special: "none",
    incidences: "none",
    pendingLeaveDays: 0,
    aguinaldoPaid: true,
    household: noDependents,
  };

  it("pays the days of the month, the leave of the year, its salario vacacional and the aguinaldo on a resignation", () => {
    const result = settle(base);
    expect(result.month).toMatchObject({ worked: { months: 0, days: 15 }, amount: 22500 });
    expect(result.leave).toMatchObject({ days: 14.17, leavePay: 21250, netDayPay: 1206, vacationPay: 17085 });
    expect(result.aguinaldo).toMatchObject({ lost: false, pending: null, previous: null, amount: 13125 });
    expect(result.dismissal).toBeNull();
    expect(result.total).toBe(73960);
  });

  it("adds the dismissal pay when the employer ends the job", () => {
    const result = settle({ ...base, reason: "dismissal" });
    expect(result.dismissal?.total).toBe(135000);
    expect(result.total).toBe(208960);
  });

  it("drops the aguinaldo and the dismissal pay for notoria mala conducta but keeps the leave (Ley 12.840 art. 3, Ley 12.590 art. 9)", () => {
    const result = settle({ ...base, reason: "misconduct" });
    expect(result.aguinaldo).toMatchObject({ lost: true, amount: 0 });
    expect(result.aguinaldo.current.amount).toBe(13125);
    expect(result.dismissal).toBeNull();
    expect(result.total).toBe(60835);
  });

  it("still pays a closed half not yet paid after a dismissal for notoria mala conducta", () => {
    const result = settle({ ...base, reason: "misconduct", end: "2026-06-10", aguinaldoPaid: false });
    expect(result.aguinaldo).toMatchObject({ lost: true, amount: 22500 });
    expect(result.total).toBe(61553.33);
  });

  it("pays the leave left from earlier years with its salario vacacional", () => {
    const result = settle({ ...base, pendingLeaveDays: 20 });
    expect(result.pendingLeave).toEqual({ days: 20, leavePay: 30000, vacationPay: 24120, total: 54120 });
    expect(result.total).toBe(128080);
  });

  it("asks about the June aguinaldo when the job ends before it is due", () => {
    const unpaid = settle({ ...base, end: "2026-06-10", aguinaldoPaid: false });
    expect(unpaid.aguinaldo.pending).toMatchObject({ half: "june", year: 2026 });
    expect(unpaid.aguinaldo.previous?.amount).toBe(22500);
    expect(unpaid.aguinaldo.current.amount).toBe(1250);
    expect(unpaid.leave).toMatchObject({ days: 8.89, leavePay: 13333.33, vacationPay: 10720 });
    expect(unpaid.total).toBe(62803.33);
    const paid = settle({ ...base, end: "2026-06-10", aguinaldoPaid: true });
    expect(paid.aguinaldo.previous).toBeNull();
    expect(paid.total).toBe(40303.33);
  });

  it("uses the days a day worker worked in the month, the half and the year when given", () => {
    const dayWorker: SettlementInput = { ...base, pay: daily(1500, 5), start: "2020-01-01", end: "2026-09-15" };
    const estimated = settle(dayWorker);
    expect(estimated.month).toMatchObject({ jornales: 10.8, amount: 16200 });
    expect(estimated.leave).toMatchObject({ jornales: 183.6, seniority: 6, days: 12.85 });
    expect(estimated.aguinaldo.current).toMatchObject({ jornales: 75.6, amount: 9450 });
    const counted = settle({ ...dayWorker, monthDays: 11, halfDays: 80, civilYearDays: 190 });
    expect(counted.month).toMatchObject({ jornales: 11, amount: 16500 });
    expect(counted.leave).toMatchObject({ jornales: 190, days: 13.3, leavePay: 19950 });
    expect(counted.aguinaldo.current).toMatchObject({ jornales: 80, amount: 10000 });
  });
});
