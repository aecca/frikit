import { describe, expect, it } from "vitest";
import { reasons, settle } from "~/lib/argentina-labor";
import { reasons as uruguayReasons, settle as uruguaySettle } from "~/lib/uruguay-labor";
import { noDependents } from "~/lib/uruguay-payroll";
import {
  type ArgentinaInput,
  argentina,
  asksRegistration,
  countedFrom,
  countries,
  pendingHalf,
  settleArgentina,
  settleUruguay,
  type UruguayInput,
  uruguay,
} from "./logic";

const dismissal: ArgentinaInput = {
  reason: "dismissal",
  start: "2019-03-01",
  end: "2026-04-15",
  salary: 1_500_000,
  bestSalary: 1_600_000,
  semesterSalary: null,
  cap: null,
  noticeGiven: false,
  unregistered: false,
  pendingVacationDays: 0,
};

const probation: ArgentinaInput = { ...dismissal, start: "2026-07-01", end: "2026-11-20", salary: 1_000_000, bestSalary: null };

function concepts(items: readonly { concept: string }[]) {
  return items.map((item) => item.concept);
}

describe("countries and rules", () => {
  it("covers Argentina and Uruguay, with every reason of each engine and dismissal first", () => {
    expect(countries).toEqual(["AR", "UY"]);
    expect(argentina.reasons).toEqual(["dismissal", "resignation"]);
    expect([...argentina.reasons].sort()).toEqual([...reasons].sort());
    expect(uruguay.reasons).toEqual(["dismissal", "resignation", "misconduct"]);
    expect([...uruguay.reasons].sort()).toEqual([...uruguayReasons].sort());
  });

  it("covers exits from the day Ley 27.802 took effect", () => {
    expect(argentina.firstDay).toBe("2026-03-06");
  });

  it("covers Uruguayan exits from the first year with aguinaldo pay days (Decreto 113/026)", () => {
    expect(uruguay.firstDay).toBe("2026-01-01");
  });

  it("reads the article 245 rules from the data", () => {
    expect(argentina.severance).toEqual({ fractionMonths: 3, minimumMonths: 1, capFloor: 67, variableMonths: 6 });
    expect(argentina.probationMonths).toBe(6);
    expect(argentina.workerNoticeDays).toBe(15);
  });
});

describe("settleArgentina", () => {
  it("passes the page's fields to the engine", () => {
    expect(settleArgentina(dismissal)).toEqual(settle({ reason: "dismissal", start: "2019-03-01", end: "2026-04-15", monthlySalary: 1_500_000, bestSalary: 1_600_000 }));
    expect(settleArgentina(dismissal).total).toBe(16_809_982.87);
    expect(settleArgentina({ ...dismissal, semesterSalary: 1_800_000, cap: 1_000_000, pendingVacationDays: 10 })).toEqual(
      settle({
        reason: "dismissal",
        start: "2019-03-01",
        end: "2026-04-15",
        monthlySalary: 1_500_000,
        bestSalary: 1_600_000,
        bestSemesterSalary: 1_800_000,
        cap: 1_000_000,
        pendingVacationDays: 10,
      }),
    );
  });

  it("pays only the final pay in probation", () => {
    const result = settleArgentina(probation);
    expect(result.probation).toBe(true);
    expect(result.severance).toBeNull();
    expect(result.items).toEqual([
      { concept: "workedDays", base: 1_000_000, days: 20, periodDays: 30, amount: 666_666.67 },
      { concept: "sac", base: 1_000_000, rate: 50, days: 143, periodDays: 184, amount: 388_586.96 },
      { concept: "vacations", base: 1_000_000, divisor: 25, days: 5.48, amount: 219_200 },
    ]);
  });

  it("drops the probation period when the job wasn't registered (LCT art. 92 bis)", () => {
    const result = settleArgentina({ ...probation, unregistered: true });
    expect(result.probation).toBe(false);
    expect(result.items.slice(0, 5)).toEqual([
      { concept: "severance", base: 1_000_000, months: 1, amount: 1_000_000 },
      { concept: "notice", base: 1_000_000, months: 1, amount: 1_000_000 },
      { concept: "noticeSac", base: 1_000_000, divisor: 12, amount: 83_333.33 },
      { concept: "integration", base: 1_000_000, days: 10, periodDays: 30, amount: 333_333.33 },
      { concept: "integrationSac", base: 333_333.33, divisor: 12, amount: 27_777.78 },
    ]);
    expect(result.total).toBe(3_718_898.07);
  });

  it("uses the notice only on a dismissal", () => {
    expect(concepts(settleArgentina({ ...dismissal, noticeGiven: true }).items)).toEqual(["severance", "workedDays", "sac", "vacations"]);
    expect(settleArgentina({ ...dismissal, reason: "resignation", noticeGiven: true })).toEqual(settleArgentina({ ...dismissal, reason: "resignation" }));
  });
});

describe("asksRegistration", () => {
  it("asks only for a dismissal inside the probation period", () => {
    expect(asksRegistration("dismissal", "2026-07-01", "2026-11-20")).toBe(true);
    expect(asksRegistration("dismissal", "2026-03-01", "2026-08-31")).toBe(true);
    expect(asksRegistration("dismissal", "2026-03-01", "2026-09-01")).toBe(false);
    expect(asksRegistration("resignation", "2026-07-01", "2026-11-20")).toBe(false);
    expect(asksRegistration("dismissal", "2026-11-20", "2026-07-01")).toBe(false);
  });
});

const monthly: UruguayInput = {
  reason: "dismissal",
  start: "2024-03-01",
  end: "2026-09-15",
  payKind: "monthly",
  pay: 45_000,
  variable: 5_000,
  daysPerWeek: 6,
  domestic: false,
  special: "none",
  incidences: "all",
  pendingLeaveDays: 3,
  aguinaldoPaid: false,
  children: 2,
  spouse: true,
  monthDays: null,
  halfDays: null,
  yearDays: null,
};

const family = { ...noDependents, children: 2, spouse: true };

describe("settleUruguay", () => {
  it("passes the page's fields to the engine", () => {
    expect(settleUruguay(monthly)).toEqual(
      uruguaySettle({
        pay: { kind: "monthly", salary: 45_000, variable: 5_000 },
        start: "2024-03-01",
        end: "2026-09-15",
        reason: "dismissal",
        domestic: false,
        special: "none",
        incidences: "all",
        pendingLeaveDays: 3,
        aguinaldoPaid: false,
        household: family,
      }),
    );
    const daily: UruguayInput = { ...monthly, payKind: "daily", pay: 1_500, variable: 100, daysPerWeek: 5.5, monthDays: 9, halfDays: null, yearDays: 160 };
    expect(settleUruguay(daily)).toEqual(
      uruguaySettle({
        pay: { kind: "daily", wage: 1_500, variable: 100, daysPerWeek: 5.5 },
        start: "2024-03-01",
        end: "2026-09-15",
        reason: "dismissal",
        domestic: false,
        special: "none",
        incidences: "all",
        pendingLeaveDays: 3,
        aguinaldoPaid: false,
        monthDays: 9,
        civilYearDays: 160,
        household: family,
      }),
    );
  });

  it("adds the dismissal pay with its incidences and keeps the leave on notoria mala conducta (Ley 10.489 art. 4, Ley 12.840 art. 3)", () => {
    const fired = settleUruguay(monthly);
    expect(fired.dismissal).toMatchObject({ entitled: true, months: 3 });
    expect(fired.dismissal?.base.total).toBeGreaterThan(50_000);
    const misconduct = settleUruguay({ ...monthly, reason: "misconduct" });
    expect(misconduct.dismissal).toBeNull();
    expect(misconduct.aguinaldo.lost).toBe(true);
    expect(misconduct.leave).toEqual(fired.leave);
  });
});

describe("pendingHalf and countedFrom", () => {
  it("asks about the June half until it is due and the December half from 1 December to its pay day (Decreto 113/026)", () => {
    expect(pendingHalf("2024-03-01", "2026-06-10")).toMatchObject({ half: "june", year: 2026, payBy: "2026-06-30" });
    expect(pendingHalf("2024-03-01", "2026-07-01")).toBeNull();
    expect(pendingHalf("2024-03-01", "2026-12-05")).toMatchObject({ half: "december", year: 2026, payBy: "2026-12-20" });
    expect(pendingHalf("2026-06-01", "2026-06-10")).toBeNull();
    expect(pendingHalf("2026-06-10", "2026-06-01")).toBeNull();
  });

  it("matches the engine for every pair of days", () => {
    const starts = ["2024-03-01", "2025-11-20", "2026-01-15", "2026-05-31", "2026-06-01", "2026-12-01"];
    const ends = ["2026-01-01", "2026-03-10", "2026-05-31", "2026-06-01", "2026-06-30", "2026-07-01", "2026-11-30", "2026-12-01", "2026-12-20", "2026-12-21", "2027-06-15"];
    for (const start of starts) {
      for (const end of ends.filter((day) => day >= start)) {
        const result = settleUruguay({ ...monthly, start, end, payKind: "daily", pay: 1_000 });
        expect(pendingHalf(start, end), `${start} ${end}`).toEqual(result.aguinaldo.pending);
        expect(countedFrom(start, end), `${start} ${end}`).toEqual({ month: result.month.from, half: result.aguinaldo.current.from, year: result.leave.from });
      }
    }
  });
});
