import { describe, expect, it, vi } from "vitest";
import { regions } from "~/lib/ecuador-labor";
import { modes } from "../ecuador-bonus-calculator/logic";
import { reasons, settle } from "./logic";

vi.hoisted(() => vi.setSystemTime(new Date("2026-12-09T12:00:00Z")));

function line(label: string, value: unknown) {
  return `${label} ${JSON.stringify(value)}`;
}

function leaves(value: unknown): unknown[] {
  if (Array.isArray(value)) return value.flatMap(leaves);
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(leaves);
  return [value];
}

function settlementLines() {
  const lines: string[] = [];
  const spans = [
    ["2026-09-01", "2026-11-12"],
    ["2023-06-01", "2026-05-31"],
    ["2023-06-01", "2026-06-01"],
    ["2019-02-18", "2026-12-07"],
    ["2000-01-10", "2027-03-10"],
    ["2024-08-05", "2026-08-14"],
  ];
  for (const [start, end] of spans) {
    for (const reason of reasons) {
      for (const mode of modes) {
        for (const region of regions) {
          for (const paid of mode === "accumulated" ? [false, true] : [false]) {
            const input = { start, end, salary: 1180.5, variable: 95.2, reason, region, mode, unusedDays: 6, unpaidFundMonths: 1, paid };
            lines.push(line(`settlement ${start} ${end} ${reason} ${mode} ${region} ${paid}`, leaves(settle(input))));
          }
        }
      }
    }
  }
  return `${lines.join("\n")}\n`;
}

describe("outputs that depend on Ecuador's labor data", () => {
  it("keeps the final settlement calculations", async () => {
    await expect(settlementLines()).toMatchFileSnapshot("../../lib/__snapshots__/country-outputs/ecuador-settlement.txt");
  });
});
