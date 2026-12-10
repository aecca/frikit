import { describe, expect, it, vi } from "vitest";
import { netSalary } from "./ecuador-labor";

vi.hoisted(() => vi.setSystemTime(new Date("2026-12-09T12:00:00Z")));

function line(label: string, value: unknown) {
  return `${label} ${JSON.stringify(value)}`;
}

function leaves(value: unknown): unknown[] {
  if (Array.isArray(value)) return value.flatMap(leaves);
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(leaves);
  return [value];
}

function salaryLines() {
  const lines: string[] = [];
  for (const gross of [0, 482, 1000, 1200, 1500, 2500, 4000, 8000, 15000]) {
    for (const dependents of [0, 3, 5]) {
      for (const expenses of [0, 6000, 25000]) {
        lines.push(line(`net ${gross} ${dependents} ${expenses}`, leaves(netSalary({ gross, dependents, expenses }))));
      }
    }
    lines.push(line(`net ${gross} disability 25000`, leaves(netSalary({ gross, expenses: 25000, disability: true }))));
    lines.push(line(`net ${gross} january`, leaves(netSalary({ gross, date: "2026-01-15" }))));
  }
  return `${lines.join("\n")}\n`;
}

describe("outputs that depend on Ecuador's income tax data", () => {
  it("keeps the net salary calculations", async () => {
    await expect(salaryLines()).toMatchFileSnapshot("./__snapshots__/country-outputs/ecuador-salary.txt");
  });
});
