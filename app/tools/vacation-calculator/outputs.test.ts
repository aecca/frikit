import { describe, expect, it, vi } from "vitest";
import { argentinaVacations, countries, exemptUmaDays, firstYears, mexicoVacations, uruguayVacations, weeks, yearsFor } from "./logic";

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

function vacationLines() {
  const lines: string[] = [];
  lines.push(line("firstYears", firstYears));
  lines.push(line("exemptUmaDays", exemptUmaDays));
  for (const country of countries) lines.push(line(`yearsFor ${country}`, [2026, 2027, 2028].map((year) => yearsFor(country, year))));
  const argentinaStarts = ["1990-05-02", "2005-12-31", "2016-01-01", "2021-12-31", "2022-01-01", "2025-11-03", "2026-03-16", "2026-07-03", "2026-07-06", "2026-09-30"];
  for (const start of argentinaStarts) {
    for (const year of [2026, 2027]) {
      for (const daysPerWeek of weeks) {
        lines.push(compact(`argentina ${start} ${year} ${daysPerWeek}`, argentinaVacations({ start, year, monthlySalary: 1_234_567.89, daysPerWeek })));
      }
    }
  }
  const mexicoStarts = ["1995-02-28", "2008-01-31", "2016-01-01", "2019-12-31", "2021-06-15", "2024-02-29", "2025-07-01", "2026-05-20"];
  for (const start of mexicoStarts) {
    for (const year of [2026, 2027]) {
      for (const [monthlySalary, premiumRate] of [
        [9_582.47, 25],
        [48_000, 35.5],
      ]) {
        lines.push(compact(`mexico ${start} ${year} ${monthlySalary} ${premiumRate}`, mexicoVacations({ start, year, monthlySalary, premiumRate })));
      }
    }
  }
  const uruguayStarts = ["1998-09-14", "2017-03-01", "2021-12-31", "2022-01-01", "2025-08-18", "2026-02-02", "2026-11-30"];
  const pays = [
    { kind: "monthly" as const, salary: 24_572, variable: 0 },
    { kind: "monthly" as const, salary: 145_000, variable: 0 },
    { kind: "daily" as const, wage: 1_350.5, variable: 0, daysPerWeek: 6 },
    { kind: "daily" as const, wage: 2_800, variable: 0, daysPerWeek: 2 },
  ];
  for (const start of uruguayStarts) {
    for (const year of [2025, 2026]) {
      for (const [index, pay] of pays.entries()) {
        const household = { children: index % 2, spouse: index > 1 };
        const result = uruguayVacations({ start, year, pay, workedDays: index === 3 ? 95 : null, ...household, date: "2026-12-09" });
        lines.push(compact(`uruguay ${start} ${year} ${index}`, { ...result, discount: result.discount.rate }));
      }
    }
  }
  return text(lines);
}

describe("outputs that depend on Argentine, Mexican and Uruguayan labor data", () => {
  it("keeps the vacation calculations", async () => {
    await expect(vacationLines()).toMatchFileSnapshot(`${snapshots}/vacation-calculator.txt`);
  });
});
