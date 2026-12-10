import { describe, expect, it, vi } from "vitest";
import { argentina, asksRegistration, countedFrom, pendingHalf, settleArgentina, settleUruguay, type UruguayInput, type UruguaySettlement, uruguay } from "./logic";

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

const starts = ["1998-05-04", "2020-02-29", "2025-11-17", "2026-06-01"];

const ends = ["2026-03-06", "2026-06-30", "2026-09-15", "2026-12-31", "2027-02-28"];

function argentinaLines() {
  const lines = [compact("AR rules", argentina)];
  for (const start of starts) {
    for (const end of ends.filter((day) => day >= start)) {
      lines.push(line(`AR asks ${start} ${end}`, argentina.reasons.map((reason) => asksRegistration(reason, start, end))));
      for (const reason of argentina.reasons) {
        const dismissal = reason === "dismissal";
        for (const unregistered of [false, true]) {
          for (const noticeGiven of dismissal ? [false, true] : [false]) {
            for (const cap of dismissal ? [null, 1_800_000] : [null]) {
              const input = { reason, start, end, salary: 2_100_000, bestSalary: 2_600_000, semesterSalary: 2_350_000, cap, noticeGiven, unregistered, pendingVacationDays: 4 };
              lines.push(compact(`AR ${start} ${end} ${reason} ${unregistered} ${noticeGiven} ${cap}`, settleArgentina(input)));
            }
          }
        }
      }
    }
  }
  return lines;
}

const uruguayStarts = ["1998-05-04", "2024-03-01", "2025-12-15", "2026-06-01"];

const uruguayEnds = ["2026-01-01", "2026-06-10", "2026-09-15", "2026-12-05", "2027-02-28"];

const uruguayPays: Pick<UruguayInput, "payKind" | "pay" | "variable" | "daysPerWeek">[] = [
  { payKind: "monthly", pay: 45_000, variable: 5_000, daysPerWeek: 6 },
  { payKind: "daily", pay: 1_500, variable: 100, daysPerWeek: 6 },
];

const uruguayCases: Pick<UruguayInput, "reason" | "domestic" | "special" | "incidences">[] = [
  { reason: "resignation", domestic: false, special: "none", incidences: "all" },
  { reason: "misconduct", domestic: false, special: "none", incidences: "all" },
  ...uruguay.incidenceOptions.map((incidences) => ({ reason: "dismissal" as const, domestic: false, special: "none" as const, incidences })),
  ...uruguay.specials.filter((special) => special !== "none").map((special) => ({ reason: "dismissal" as const, domestic: false, special, incidences: "all" as const })),
  { reason: "dismissal", domestic: true, special: "none", incidences: "all" },
];

function uruguayOutput(result: UruguaySettlement) {
  return { ...result, leave: { ...result.leave, discount: result.leave.discount.rate } };
}

function uruguayLines() {
  const lines = [compact("UY rules", uruguay)];
  for (const start of uruguayStarts) {
    for (const end of uruguayEnds.filter((day) => day >= start)) {
      lines.push(line(`UY asks ${start} ${end}`, [pendingHalf(start, end), countedFrom(start, end)]));
      for (const pay of uruguayPays) {
        for (const item of uruguayCases) {
          const input: UruguayInput = {
            start,
            end,
            ...pay,
            ...item,
            pendingLeaveDays: 4,
            aguinaldoPaid: false,
            children: 1,
            spouse: false,
            monthDays: null,
            halfDays: null,
            yearDays: null,
          };
          const label = `UY ${start} ${end} ${pay.payKind} ${item.reason} ${item.domestic} ${item.special} ${item.incidences}`;
          lines.push(compact(label, uruguayOutput(settleUruguay(input))));
          if (item.reason === "resignation" && pendingHalf(start, end)) lines.push(compact(`${label} paid`, uruguayOutput(settleUruguay({ ...input, aguinaldoPaid: true }))));
        }
      }
    }
  }
  return lines;
}

describe("outputs that depend on Argentine and Uruguayan labor data", () => {
  it("keeps the dismissal calculations", async () => {
    await expect(text([...argentinaLines(), ...uruguayLines()])).toMatchFileSnapshot(`${snapshots}/dismissal-calculator.txt`);
  });
});
