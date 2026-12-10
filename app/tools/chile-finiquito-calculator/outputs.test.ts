import { describe, expect, it, vi } from "vitest";
import { type Cause, calendarDays, causes, elapsed, settle, surchargeRate, ufOn, yearlyVacation } from "./logic";

vi.hoisted(() => vi.setSystemTime(new Date("2026-12-09T12:00:00Z")));

const snapshots = "../../lib/__snapshots__/country-outputs";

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

function finiquitoLines() {
  const lines: string[] = [];
  for (const date of ["2026-06-15", "2026-12-01", "2026-12-31", "2027-01-01", "2027-03-01"]) lines.push(line(`ufOn ${date}`, ufOn(date)));
  lines.push(line("yearlyVacation", Array.from({ length: 26 }, (_, years) => [yearlyVacation(years, false), yearlyVacation(years, true)])));
  lines.push(line("surchargeRate", causes.flatMap((cause: Cause) => [surchargeRate(cause, false), surchargeRate(cause, true)])));
  const counts = [
    ["2021-03-15", "2021-11-17"],
    ["2024-01-31", "2024-03-01"],
    ["2020-02-29", "2026-02-28"],
    ["1980-03-01", "2026-12-09"],
  ];
  for (const [from, to] of counts) lines.push(compact(`elapsed ${from} ${to}`, elapsed(from, to)));
  for (const end of ["2026-09-17", "2026-12-04", "2026-12-24", "2026-12-31"]) {
    lines.push(line(`calendarDays ${end}`, [0.5, 1, 5, 10.25, 15, 21.5].map((days) => calendarDays(end, days))));
  }
  const spans = [
    ["2026-03-02", "2026-11-30"],
    ["2019-04-01", "2026-11-30"],
    ["2012-06-18", "2026-12-18"],
    ["1979-10-01", "2026-12-31"],
    ["2025-06-30", "2026-07-01"],
  ];
  for (const [index, [start, end]] of spans.entries()) {
    for (const cause of causes) {
      for (const unjustified of cause === "resignation" ? [false] : [false, true]) {
        for (const salary of [900000, 4500000]) {
          const input = {
            start,
            end,
            salary,
            extras: 150000,
            cause,
            unjustified,
            implausible: cause === "misconduct" && unjustified && index % 2 === 0,
            noticeGiven: cause === "needs" && index === 2,
            unpaidDays: 4,
            vacationDays: 3,
            southern: index === 3,
            uf: ufOn("2026-12-09"),
          };
          lines.push(compact(`finiquito ${start} ${end} ${cause} ${unjustified} ${salary}`, settle(input)));
        }
      }
    }
  }
  return text(lines);
}

describe("outputs that depend on Chilean labor data", () => {
  it("keeps the Chilean finiquito calculations", async () => {
    await expect(finiquitoLines()).toMatchFileSnapshot(`${snapshots}/chile-finiquito-calculator.txt`);
  });
});
