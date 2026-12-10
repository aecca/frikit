import { describe, expect, it, vi } from "vitest";
import { inssOn, irrfOn } from "~/lib/brazil-labor";
import { thirteenth } from "./logic";

vi.hoisted(() => vi.setSystemTime(new Date("2026-12-09T12:00:00Z")));

function leaves(value: unknown): unknown[] {
  if (Array.isArray(value)) return value.flatMap(leaves);
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(leaves);
  return [value];
}

function compact(label: string, value: unknown) {
  return `${label} ${JSON.stringify(leaves(value))}`;
}

function thirteenthLines() {
  const lines: string[] = [];
  const bases = Array.from({ length: 41 }, (_, index) => index * 250);
  lines.push(compact("inss", bases.map((base) => Math.round(inssOn(base) * 100) / 100)));
  lines.push(compact("irrf", bases.map((base) => irrfOn(base, 0))));
  const starts = [null, "2025-07-01", "2026-01-01", "2026-01-17", "2026-01-18", "2026-06-15", "2026-06-16", "2026-11-20", "2026-12-17", "2026-12-18"];
  for (const salary of [1621, 3000, 4500.75, 6000, 8475.55, 12000]) {
    for (const variable of [0, 640]) {
      for (const start of starts) {
        for (const dependents of [0, 3]) {
          lines.push(compact(`thirteenth ${salary} ${variable} ${start} ${dependents}`, thirteenth({ year: 2026, start, salary, variable, dependents })));
        }
      }
    }
  }
  return `${lines.join("\n")}\n`;
}

describe("outputs that depend on country data", () => {
  it("keeps the Brazilian 13th salary calculations", async () => {
    await expect(thirteenthLines()).toMatchFileSnapshot("../../lib/__snapshots__/country-outputs/thirteenth-salary-calculator.txt");
  });
});
