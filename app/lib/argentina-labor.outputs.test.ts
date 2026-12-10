import { describe, expect, it, vi } from "vitest";
import {
  calculateNetSalary,
  calculateSac,
  calculateVacations,
  type DaysPerWeek,
  type Half,
  probationMonths,
  reasons,
  settle,
  unusedVacations,
  withholdingTable,
  workerNoticeDays,
} from "./argentina-labor";

vi.hoisted(() => vi.setSystemTime(new Date("2026-12-09T12:00:00Z")));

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

const halves: Half[] = [1, 2];

const weeks: DaysPerWeek[] = [5, 6];

const starts = ["2004-11-20", "2019-03-01", "2021-08-31", "2026-02-10", "2026-07-01"];

const ends = ["2026-01-15", "2026-04-30", "2026-08-31", "2026-12-18", "2027-03-05"];

const families = [{}, { spouse: true, children: 2, disabledChildren: 1 }];

function argentinaLaborLines() {
  const lines = [line("probationMonths", probationMonths), line("workerNoticeDays", workerNoticeDays), line("reasons", reasons)];
  for (const year of [2025, 2026, 2027]) {
    for (const half of halves) {
      for (const start of starts) {
        for (const end of [null, "2026-03-20", "2026-10-31"]) {
          lines.push(compact(`sac ${year} ${half} ${start} ${end}`, calculateSac({ year, half, bestSalary: 1_850_000, start, end })));
        }
      }
    }
  }
  for (const start of starts) {
    for (const year of [2026, 2027]) {
      for (const daysPerWeek of weeks) {
        lines.push(compact(`vacations ${start} ${year} ${daysPerWeek}`, calculateVacations({ start, year, monthlySalary: 1_234_567, daysPerWeek })));
      }
    }
  }
  for (const start of starts) {
    for (const end of ends.filter((day) => day >= start)) {
      lines.push(compact(`unused ${start} ${end}`, unusedVacations({ start, end, monthlySalary: 1_234_567 })));
      for (const reason of reasons) {
        for (const noticeGiven of [false, true]) {
          for (const cap of [null, 2_500_000]) {
            const input = { reason, start, end, monthlySalary: 2_100_000, bestSalary: 2_600_000, bestSemesterSalary: 2_350_000, cap, noticeGiven, pendingVacationDays: 3 };
            lines.push(compact(`settle ${start} ${end} ${reason} ${noticeGiven} ${cap}`, settle(input)));
          }
        }
      }
    }
  }
  for (const date of ["2025-12-31", "2026-01-31", "2026-06-30", "2026-07-01", "2026-12-09", "2027-02-15"]) {
    lines.push(compact(`withholding ${date}`, withholdingTable(date)));
    for (const gross of [90_000, 1_500_000, 3_200_000, 4_800_000, 9_000_000, 40_000_000]) {
      for (const family of families) {
        lines.push(compact(`net ${date} ${gross} ${JSON.stringify(family)}`, calculateNetSalary({ gross, date, ...family })));
      }
    }
  }
  lines.push(compact("net today", calculateNetSalary({ gross: 3_200_000 })));
  return text(lines);
}

describe("outputs that depend on Argentine labor data", () => {
  it("keeps the Argentine labor calculations", async () => {
    await expect(argentinaLaborLines()).toMatchFileSnapshot("./__snapshots__/country-outputs/argentina-labor.txt");
  });
});
