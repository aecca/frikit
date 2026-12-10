import { describe, expect, it, vi } from "vitest";
import { bonuses, regions } from "~/lib/ecuador-labor";
import { calculateBonus, modes } from "./logic";

vi.hoisted(() => vi.setSystemTime(new Date("2026-12-09T12:00:00Z")));

function line(label: string, value: unknown) {
  return `${label} ${JSON.stringify(value)}`;
}

function leaves(value: unknown): unknown[] {
  if (Array.isArray(value)) return value.flatMap(leaves);
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(leaves);
  return [value];
}

function bonusLines() {
  const lines: string[] = [];
  const dates: [string | null, string | null][] = [
    [null, null],
    ["2025-03-15", null],
    [null, "2026-10-20"],
    ["2026-04-02", "2026-06-30"],
    ["2027-01-10", null],
  ];
  for (const bonus of bonuses) {
    for (const region of bonus === "thirteenth" ? regions.slice(0, 1) : regions) {
      for (const year of [2026, 2027]) {
        for (const mode of modes) {
          for (const [start, end] of dates) {
            const result = calculateBonus({ bonus, region, year, mode, start, end, pay: 937.45 });
            lines.push(line(`bonus ${bonus} ${region} ${year} ${mode} ${start} ${end}`, leaves(result)));
          }
        }
      }
    }
  }
  return `${lines.join("\n")}\n`;
}

describe("outputs that depend on Ecuador's labor data", () => {
  it("keeps the 13th and 14th salary calculations", async () => {
    await expect(bonusLines()).toMatchFileSnapshot("../../lib/__snapshots__/country-outputs/ecuador-bonus.txt");
  });
});
