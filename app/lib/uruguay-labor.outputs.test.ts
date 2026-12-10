import { describe, expect, it, vi } from "vitest";
import {
  aguinaldo,
  dismissal,
  halves,
  incidenceOptions,
  type Leave,
  leave,
  leaveDaysFor,
  type Pay,
  periodAt,
  periodOf,
  reasons,
  rules,
  type Settlement,
  settle,
  specials,
  upcomingPeriod,
} from "~/lib/uruguay-labor";
import { bpcOn, type Household, noDependents, payroll } from "~/lib/uruguay-payroll";

vi.hoisted(() => vi.setSystemTime(new Date("2026-12-09T12:00:00Z")));

function line(label: string, value: unknown) {
  return `${label} ${JSON.stringify(value)}`;
}

function text(lines: string[]) {
  return `${lines.join("\n")}\n`;
}

function leaves(value: unknown): unknown[] {
  if (Array.isArray(value)) return value.flatMap(leaves);
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(leaves);
  return [value];
}

function compact(label: string, value: unknown) {
  return line(label, leaves(value));
}

function leaveOutput(result: Leave) {
  return { ...result, discount: result.discount.rate };
}

function settlementOutput(result: Settlement) {
  return { ...result, leave: leaveOutput(result.leave) };
}

const households: [string, Household][] = [
  ["single", noDependents],
  ["spouse", { ...noDependents, spouse: true }],
  ["children", { ...noDependents, children: 2 }],
  ["disabled-half", { ...noDependents, disabledChildren: 1, childShare: 50 }],
  ["family", { ...noDependents, children: 1, spouse: true, otherDeductions: 3000 }],
];

const pays: [string, Pay][] = [
  ["monthly", { kind: "monthly", salary: 45000, variable: 5000 }],
  ["low", { kind: "monthly", salary: 25383, variable: 0 }],
  ["high", { kind: "monthly", salary: 180000, variable: 20000 }],
  ["daily", { kind: "daily", wage: 1500, variable: 100, daysPerWeek: 5 }],
  ["six-days", { kind: "daily", wage: 1200, variable: 0, daysPerWeek: 6 }],
];

function payrollLines() {
  const lines = [line("rules", rules)];
  for (const date of ["2025-06-30", "2025-12-31", "2026-01-01", "2026-12-09", "2027-03-01"]) lines.push(line(`bpc ${date}`, bpcOn(date)));
  const grosses = [0, 10000, 17160, 17160.01, 30000, 48048, 50000, 68640, 68640.01, 100000, 102960, 102960.01, 150000, 288836, 400000, 1000000];
  for (const gross of grosses) {
    for (const [name, household] of households) lines.push(compact(`payroll ${gross} ${name}`, payroll({ ...household, gross })));
  }
  lines.push(compact("payroll 2025 100000 single", payroll({ ...noDependents, gross: 100000, date: "2025-11-30" })));
  return lines;
}

function aguinaldoLines() {
  const lines: string[] = [];
  for (const date of ["2025-12-01", "2026-03-10", "2026-05-31", "2026-06-01", "2026-06-30", "2026-07-01", "2026-11-30", "2026-12-01", "2026-12-20", "2026-12-21"]) {
    lines.push(line(`period ${date}`, { at: periodAt(date), upcoming: upcomingPeriod(date) }));
  }
  const spans: [string, string, string | null][] = [
    ["full", "2020-01-01", null],
    ["joined", "2026-08-15", null],
    ["left", "2020-01-01", "2026-03-10"],
    ["short", "2026-02-10", "2026-04-20"],
    ["outside", "2027-01-01", null],
  ];
  for (const [half, year] of [["june", 2026], ["december", 2026], ["june", 2027]] as const) {
    for (const [name, pay] of pays) {
      for (const [span, start, end] of spans) lines.push(compact(`aguinaldo ${half} ${year} ${name} ${span}`, aguinaldo({ period: periodOf(half, year), pay, start, end })));
    }
  }
  lines.push(compact("aguinaldo december 2026 daily counted", aguinaldo({ period: periodOf("december", 2026), pay: pays[3][1], start: "2020-01-01", end: null, days: 118 })));
  lines.push(line("halves", halves));
  return lines;
}

function leaveLines() {
  const lines = [line("leave days", [0, 1, 4, 5, 7, 8, 11, 12, 15, 16, 20, 24, 30, 40].map((years) => [years, leaveDaysFor(years).total]))];
  const starts = ["1993-05-10", "2015-01-01", "2021-02-01", "2025-03-15", "2026-03-15", "2026-12-31"];
  for (const year of [2025, 2026]) {
    for (const [name, pay] of pays) {
      for (const start of starts) lines.push(compact(`leave ${year} ${name} ${start}`, leaveOutput(leave({ pay, start, year, end: null, household: noDependents }))));
    }
  }
  for (const end of ["2026-01-31", "2026-06-30", "2026-09-15"]) {
    for (const [name, pay] of pays) lines.push(compact(`leave 2026 ${name} ends ${end}`, leaveOutput(leave({ pay, start: "2015-01-01", year: 2026, end, household: noDependents }))));
  }
  for (const [name, household] of households) {
    lines.push(compact(`leave 2026 high ${name}`, leaveOutput(leave({ pay: pays[2][1], start: "2015-01-01", year: 2026, end: null, household }))));
  }
  lines.push(compact("leave 2026 daily counted", leave({ pay: pays[3][1], start: "2015-01-01", year: 2026, end: null, days: 280, household: noDependents })));
  return lines;
}

function dismissalLines() {
  const lines: string[] = [];
  const spans: [string, string][] = [
    ["2026-06-01", "2026-06-14"],
    ["2026-03-18", "2026-06-15"],
    ["2025-06-16", "2026-06-15"],
    ["2024-03-01", "2026-06-15"],
    ["2021-06-15", "2026-06-15"],
    ["2010-01-01", "2026-06-15"],
  ];
  for (const [name, pay] of pays) {
    for (const [start, end] of spans) {
      for (const domestic of [false, true]) {
        const input = { pay, start, end, domestic, incidences: "none" as const, special: "none" as const, household: noDependents };
        lines.push(compact(`dismissal ${name} ${start} ${end} ${domestic}`, dismissal(input)));
      }
    }
    for (const incidences of incidenceOptions) {
      for (const special of specials) {
        const input = { pay, start: "2024-03-01", end: "2026-06-15", domestic: false, incidences, special, household: noDependents };
        lines.push(compact(`dismissal ${name} ${incidences} ${special}`, dismissal(input)));
      }
    }
  }
  const counted: [string, string, number[]][] = [
    ["2023-06-01", "2026-05-31", [250, 180, 90]],
    ["2025-01-15", "2026-05-31", [200, 80]],
    ["2026-01-01", "2026-05-31", [100]],
    ["2026-01-01", "2026-05-31", [101]],
    ["2015-01-01", "2026-05-31", [300, 300, 300, 300, 300, 300, 300]],
  ];
  for (const [start, end, yearDays] of counted) {
    const input = { pay: pays[3][1], start, end, domestic: false, incidences: "none" as const, special: "none" as const, yearDays, household: noDependents };
    lines.push(compact(`dismissal daily counted ${start} ${end} ${yearDays.join(",")}`, dismissal(input)));
  }
  return lines;
}

function settlementLines() {
  const lines: string[] = [];
  const ends = ["2026-01-31", "2026-03-15", "2026-06-10", "2026-06-30", "2026-09-15", "2026-11-30", "2026-12-15", "2026-12-31"];
  const base = {
    start: "2022-04-11",
    domestic: false,
    special: "none" as const,
    incidences: "aguinaldoAndLeave" as const,
    pendingLeaveDays: 5,
    aguinaldoPaid: false,
    household: noDependents,
  };
  for (const [name, pay] of [pays[0], pays[3]]) {
    for (const end of ends) {
      for (const reason of reasons) lines.push(compact(`settle ${name} ${end} ${reason}`, settlementOutput(settle({ ...base, pay, end, reason }))));
    }
  }
  for (const end of ["2026-06-10", "2026-06-30", "2026-12-15"]) {
    lines.push(compact(`settle monthly ${end} dismissal paid`, settlementOutput(settle({ ...base, pay: pays[0][1], end, reason: "dismissal", aguinaldoPaid: true }))));
  }
  const dayWorker = {
    pay: pays[4][1],
    start: "2024-10-01",
    end: "2026-09-15",
    reason: "dismissal" as const,
    domestic: true,
    special: "pregnancy" as const,
    incidences: "all" as const,
    pendingLeaveDays: 0,
    aguinaldoPaid: true,
    monthDays: 12,
    halfDays: 90,
    civilYearDays: 200,
    yearDays: [260, 60],
    household: { ...noDependents, children: 1 },
  };
  lines.push(compact("settle daily counted", settle(dayWorker)));
  return lines;
}

describe("Uruguayan labor outputs", () => {
  it("keeps the Uruguayan labor calculations", async () => {
    const lines = [...payrollLines(), ...aguinaldoLines(), ...leaveLines(), ...dismissalLines(), ...settlementLines()];
    await expect(text(lines)).toMatchFileSnapshot("./__snapshots__/country-outputs/uruguay-labor.txt");
  });
});
