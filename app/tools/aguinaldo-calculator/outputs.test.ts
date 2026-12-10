import { describe, expect, it, vi } from "vitest";
import {
  argentinaAguinaldo,
  argentinaShare,
  countries,
  dailyDivisor,
  exemptDays,
  halves,
  legalDays,
  mexicoAguinaldo,
  type Pay,
  periodOf,
  upcomingPeriod,
  uruguayAguinaldo,
  uruguayDivisor,
  uruguayFirstYear,
  weeksPerMonth,
} from "./logic";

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

function aguinaldoLines() {
  const lines = [line("rules", { argentinaShare, legalDays, dailyDivisor, exemptDays, uruguayDivisor, weeksPerMonth, uruguayFirstYear })];
  for (const country of countries) {
    for (const year of [2025, 2026, 2027, 2028]) {
      for (const half of halves) lines.push(compact(`periodOf ${country} ${half} ${year}`, periodOf(country, half, year)));
    }
    for (const date of ["2026-01-01", "2026-06-30", "2026-07-01", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-31"]) {
      lines.push(compact(`upcomingPeriod ${country} ${date}`, upcomingPeriod(country, date)));
    }
  }
  const spans = [
    [null, null],
    ["2026-03-16", null],
    [null, "2026-09-30"],
    ["2026-08-15", "2026-11-20"],
    ["2027-01-10", null],
  ] as const;
  for (const [half, year] of [["june", 2026], ["december", 2026], ["june", 2028]] as const) {
    const period = periodOf("AR", half, year);
    for (const bestSalary of [900000, 2500000]) {
      for (const [start, end] of spans) {
        lines.push(compact(`argentina ${half} ${year} ${bestSalary} ${start} ${end}`, argentinaAguinaldo({ period, bestSalary, start, end })));
      }
    }
  }
  for (const year of [2025, 2026, 2027, 2028]) {
    const period = periodOf("MX", "december", year);
    for (const monthly of [6000, 9451.2, 15000, 60000]) {
      for (const days of [15, 30]) {
        for (const start of [null, `${year}-07-01`, `${year}-12-25`]) {
          lines.push(compact(`mexico ${year} ${monthly} ${days} ${start}`, mexicoAguinaldo({ period, monthly, days, start })));
        }
      }
    }
  }
  const pays: Pay[] = [
    { kind: "monthly", salary: 30000, variable: 0 },
    { kind: "monthly", salary: 85000.5, variable: 0 },
    { kind: "daily", wage: 1500, variable: 0, daysPerWeek: 5 },
    { kind: "daily", wage: 2000, variable: 0, daysPerWeek: 3 },
  ];
  const uruguaySpans = [...spans.slice(0, 4), ["2026-12-10", null]] as const;
  for (const [half, year] of [["june", 2026], ["december", 2026], ["june", 2027]] as const) {
    const period = periodOf("UY", half, year);
    for (const pay of pays) {
      for (const days of pay.kind === "daily" ? [null, 90] : [null]) {
        for (const [start, end] of uruguaySpans) {
          lines.push(compact(`uruguay ${half} ${year} ${JSON.stringify(pay)} ${days} ${start} ${end}`, uruguayAguinaldo({ period, pay, start, end, days })));
        }
      }
    }
  }
  return text(lines);
}

describe("outputs that depend on Argentine, Mexican and Uruguayan aguinaldo data", () => {
  it("keeps the aguinaldo calculations", async () => {
    await expect(aguinaldoLines()).toMatchFileSnapshot(`${snapshots}/aguinaldo-calculator.txt`);
  });
});
