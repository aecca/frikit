import { describe, expect, it, vi } from "vitest";
import { sellableDays, vacationDays, vacationPay } from "./logic";

vi.hoisted(() => vi.setSystemTime(new Date("2026-12-09T12:00:00Z")));

function leaves(value: unknown): unknown[] {
  if (Array.isArray(value)) return value.flatMap(leaves);
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(leaves);
  return [value];
}

function compact(label: string, value: unknown) {
  return `${label} ${JSON.stringify(leaves(value))}`;
}

function vacationLines() {
  const lines: string[] = [];
  const absences = Array.from({ length: 35 }, (_, index) => index);
  lines.push(compact("days", absences.map(vacationDays)));
  lines.push(compact("sellable", absences.map((count) => sellableDays(vacationDays(count)))));
  for (const salary of [1621, 3000, 6000, 8000, 12000]) {
    for (const variable of [0, 640]) {
      for (const count of [0, 6, 15, 24]) {
        const most = sellableDays(vacationDays(count));
        for (const soldDays of [0, most / 2, most]) {
          for (const advance of [false, true]) {
            for (const dependents of [0, 2]) {
              const start = soldDays === most ? "2027-01-04" : null;
              const result = vacationPay({ salary, variable, absences: count, soldDays, advance, dependents, start });
              lines.push(compact(`vacation ${salary} ${variable} ${count} ${soldDays} ${advance} ${dependents}`, result));
            }
          }
        }
      }
    }
  }
  return `${lines.join("\n")}\n`;
}

describe("outputs that depend on country data", () => {
  it("keeps the Brazilian vacation pay calculations", async () => {
    await expect(vacationLines()).toMatchFileSnapshot("../../lib/__snapshots__/country-outputs/brazil-vacation-calculator.txt");
  });
});
