import { describe, expect, it, vi } from "vitest";
import { days360, dismissalDays, firstDay, minimumWageOn, premiumWindow, settle, transportOn } from "./logic";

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

function settlementLines() {
  const lines = [line("firstDay", firstDay)];
  for (const date of ["2025-06-01", "2026-01-01", "2026-12-31", "2027-06-01"]) {
    lines.push(line(`rates ${date}`, [minimumWageOn(date), transportOn(date)]));
  }
  for (const date of ["2026-05-31", "2026-06-01", "2026-06-30", "2026-07-01", "2026-11-30", "2026-12-01", "2026-12-20", "2026-12-21"]) {
    lines.push(compact(`premiumWindow ${date}`, premiumWindow(date)));
  }
  const counts = [
    ["2026-01-01", "2026-12-31"],
    ["2026-01-31", "2026-03-01"],
    ["2024-02-29", "2026-02-28"],
    ["1990-05-02", "2002-12-27"],
  ];
  for (const [from, to] of counts) lines.push(line(`days360 ${from} ${to}`, days360(from, to)));
  for (const service of [1, 360, 361, 1800, 3600, 7200]) {
    lines.push(line(`dismissalDays ${service}`, [dismissalDays("2015-01-01", service, 3000000, 1750905), dismissalDays("2015-01-01", service, 18000000, 1750905), dismissalDays("1990-01-01", service, 3000000, 1750905)]));
  }
  const spans = [
    ["2026-01-15", "2026-06-20"],
    ["2018-03-01", "2026-12-10"],
    ["1991-02-01", "2026-09-30"],
    ["2025-11-03", "2026-02-10"],
    ["2024-07-01", "2026-12-31"],
  ];
  const exits = [
    { dismissed: false, contract: "indefinite" as const },
    { dismissed: true, contract: "indefinite" as const },
    { dismissed: true, contract: "fixed" as const },
  ];
  for (const [start, end] of spans) {
    for (const exit of exits) {
      for (const salary of [1750905, 3600000, 18000000]) {
        for (const premiumPaid of [false, true]) {
          const input = { start, end, salary, ...exit, agreedEnd: "2027-03-31", unpaidDays: 7, vacationTaken: 10, premiumPaid };
          lines.push(compact(`settlement ${start} ${end} ${exit.dismissed ? exit.contract : "resignation"} ${salary} ${premiumPaid}`, settle(input)));
        }
      }
    }
  }
  return text(lines);
}

describe("outputs that depend on Colombian labor data", () => {
  it("keeps the Colombian settlement calculations", async () => {
    await expect(settlementLines()).toMatchFileSnapshot(`${snapshots}/colombia-settlement-calculator.txt`);
  });
});
