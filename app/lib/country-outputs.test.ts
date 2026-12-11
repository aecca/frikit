import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { familyAllowanceOn, type Health, healthBonus, regimes, regimeShare } from "~/lib/peru-labor";
import { isoDate, yearOf } from "~/tools/business-days/calendar";
import type { Holiday } from "~/tools/business-days/holidays";
import { calendars, countries, hasOptionalDays, holidaysOf, optionalDaysOf, verifiedYears, yearRange } from "~/tools/business-days/logic";
import { calculateCts, type Deposit, periodOf } from "~/tools/cts-calculator/logic";
import { calculateFee, type Direction, retentionFrom, retentionRate, suspensionLimit } from "~/tools/fee-receipt-calculator/logic";
import { exits, firstDay, minimumWageOn, settle as settleFiniquito, vacationDays } from "~/tools/finiquito-calculator/logic";
import { calculateGratification, type Half, semesterOf } from "~/tools/gratification-calculator/logic";
import { countries as cardCountries, minimumFor, type Plan, payOff } from "~/tools/minimum-payment-calculator/logic";
import { procedureIds, procedures } from "~/tools/ready-to-submit/procedures";
import { calculateSalary, childShares, type CountrySalaryCode, peruAfpRate } from "~/tools/salary-calculator/logic";
import { reasons as settlementReasons, settle as settleSettlement } from "~/tools/settlement-calculator/logic";
import { dueDates, isOfficial, periodYears, sourceOf, type Taxpayer } from "~/tools/sunat-due-dates/logic";
import { noticeDays, notices, reasons as terminationReasons, settle as settleTermination } from "~/tools/termination-calculator/logic";
import { calculateVat, countries as vatCountries, vat } from "~/tools/vat-calculator/logic";

vi.hoisted(() => vi.setSystemTime(new Date("2026-12-08T12:00:00Z")));

const snapshots = "./__snapshots__/country-outputs";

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

function digest(lines: string[]) {
  return createHash("sha256").update(lines.join("\n")).digest("hex").slice(0, 16);
}

const detailedYears = { from: 2015, to: 2035 };

function shortDate(day: number, year: number) {
  return yearOf(day) === year ? isoDate(day).slice(5) : isoDate(day);
}

function holidayLines() {
  const lines: string[] = [];
  for (const country of countries) {
    const names = new Map<string, number>();
    const code = (holiday: Holiday, year: number) => {
      const name = `${holiday.name.es} | ${holiday.name.pt} | ${holiday.name.en}`;
      if (!names.has(name)) names.set(name, names.size);
      const moved = holiday.movedFrom === undefined ? "" : `<${shortDate(holiday.movedFrom, year)}`;
      return `${shortDate(holiday.day, year)}${moved}=${names.get(name)}`;
    };
    const years = new Map<number, string>();
    for (let year = yearRange.min; year <= yearRange.max; year++) {
      const holidays = holidaysOf(country, year).map((holiday) => code(holiday, year));
      const optional = optionalDaysOf(country, year).map((holiday) => code(holiday, year));
      years.set(year, [year, ...holidays, ...(optional.length ? ["+", ...optional] : [])].join(" "));
    }
    lines.push(`# ${country} ${calendars[country].source} verified ${verifiedYears(country).join(",")} optional ${hasOptionalDays(country)}`);
    lines.push(...[...names.keys()].map((name, index) => `${index}: ${name}`));
    for (let year = detailedYears.from; year <= detailedYears.to; year++) lines.push(years.get(year) ?? "");
    for (let decade = yearRange.min; decade <= yearRange.max; decade += 10) {
      const decadeLines = Array.from({ length: 10 }, (_, index) => years.get(decade + index) ?? "");
      lines.push(`${decade}-${decade + 9} ${digest(decadeLines)}`);
    }
  }
  return text(lines);
}

function sunatLines() {
  const lines = [line("periods", periodYears())];
  const taxpayers: Taxpayer[] = [...Array.from({ length: 10 }, (_, digit) => ({ digit, good: false as const })), { good: true }];
  for (let year = 2025; year <= 2028; year++) {
    lines.push(`${year} ${isOfficial(year) ? "official" : "computed"} ${sourceOf(year)}`);
    for (const taxpayer of taxpayers) {
      const dates = dueDates(year, taxpayer).map((due) => `${isoDate(due.declaration)}/${isoDate(due.registers)}`);
      lines.push(`${year} ${taxpayer.good ? "good" : taxpayer.digit} ${dates.join(" ")}`);
    }
  }
  return text(lines);
}

const healths: Health[] = ["essalud", "eps"];

function peruLaborLines() {
  const lines = [line("regimeShare", regimeShare), line("healthBonus", healthBonus)];
  for (const date of ["2018-04-01", "2021-12-31", "2022-04-30", "2022-05-01", "2024-12-31", "2025-01-01", "2026-09-30", "2026-10-01", "2027-07-01"]) {
    lines.push(line(`familyAllowanceOn ${date}`, familyAllowanceOn(date)));
  }
  lines.push(line("fee", { retentionRate, retentionFrom, suspensionLimit }));
  const directions: Direction[] = ["gross", "net"];
  for (const amount of [0, 100, 1380, 1380.01, 1500, 1500.01, 1630.43, 2000, 12345.67]) {
    for (const direction of directions) {
      for (const suspended of [false, true]) lines.push(compact(`fee ${amount} ${direction} ${suspended}`, calculateFee(amount, direction, suspended)));
    }
  }
  const deposits: [Deposit, number][] = [
    ["may", 2022],
    ["november", 2022],
    ["may", 2025],
    ["november", 2025],
    ["may", 2026],
    ["november", 2026],
    ["may", 2027],
  ];
  for (const [deposit, year] of deposits) {
    const period = periodOf(deposit, year);
    lines.push(line(`cts period ${deposit} ${year}`, period));
    for (const regime of regimes) {
      for (const family of [false, true]) {
        for (const [months, days] of [[6, 0], [3, 15], [0, 29], [0, 30]]) {
          const result = calculateCts({ period, salary: 2500, family, variable: 300, gratification: 2700, months, days, regime });
          lines.push(compact(`cts ${deposit} ${year} ${regime} ${family} ${months}/${days}`, result));
        }
      }
    }
  }
  const halves: [Half, number][] = [
    ["july", 2022],
    ["december", 2024],
    ["july", 2025],
    ["december", 2026],
    ["july", 2027],
  ];
  for (const [half, year] of halves) {
    const semester = semesterOf(half, year);
    lines.push(line(`gratification semester ${half} ${year}`, semester));
    for (const regime of regimes) {
      for (const health of healths) {
        for (const family of [false, true]) {
          for (const months of [6, 4, 0]) {
            const result = calculateGratification({ semester, salary: 2500, family, variable: 300, months, regime, health });
            lines.push(compact(`gratification ${half} ${year} ${regime} ${health} ${family} ${months}`, result));
          }
        }
      }
    }
  }
  const spans = [
    ["2021-03-10", "2022-06-15"],
    ["2024-01-01", "2026-12-31"],
    ["2025-02-20", "2025-07-10"],
    ["2025-11-03", "2026-01-20"],
    ["2019-05-01", "2026-10-05"],
    ["2026-01-01", "2026-03-15"],
    ["2023-08-14", "2027-05-12"],
    ["2026-06-01", "2026-12-10"],
  ];
  spans.forEach(([start, end], index) => {
    for (const regime of regimes) {
      for (const reason of settlementReasons) {
        for (const paid of [false, true]) {
          const family = paid;
          const health = healths[index % 2];
          const input = { start, end, salary: 3200, family, variable: 250, regime, health, reason, contractEnd: null, pendingDays: 10, expiredDays: 5, paid };
          lines.push(compact(`settlement ${start} ${end} ${regime} ${reason} ${family} ${paid}`, settleSettlement(input)));
        }
      }
    }
    const contractEnd = `${Number(end.slice(0, 4)) + 1}${end.slice(4)}`;
    for (const regime of regimes) {
      const input = { start, end, salary: 3200, family: true, variable: 0, regime, health: healths[0], reason: "dismissal" as const, contractEnd, pendingDays: 0, expiredDays: 0, paid: false };
      lines.push(compact(`settlement ${start} ${end} ${regime} until ${contractEnd}`, settleSettlement(input)));
    }
  });
  return text(lines);
}

function finiquitoLines() {
  const lines = [line("firstDay", firstDay)];
  lines.push(line("vacationDays", Array.from({ length: 41 }, (_, year) => vacationDays(year))));
  for (const date of ["2025-06-01", "2026-01-01", "2026-12-31", "2027-01-01", "2028-03-01"]) {
    lines.push(line(`minimumWageOn ${date}`, [minimumWageOn(date, false), minimumWageOn(date, true)]));
  }
  const spans = [
    ["2026-01-15", "2026-11-30"],
    ["2010-03-01", "2026-07-15"],
    ["2020-02-29", "2027-02-28"],
    ["2026-12-01", "2026-12-31"],
    ["2005-06-10", "2027-12-20"],
  ];
  for (const [start, end] of spans) {
    for (const exit of exits) {
      for (const border of [false, true]) {
        for (const monthly of [9000, 60000]) {
          for (const bonusPaid of [false, true]) {
            const input = { start, end, monthly, exit, bonusDays: 15, vacationRate: 0.25, pendingDays: 3, unpaidDays: 4, border, bonusPaid };
            lines.push(compact(`finiquito ${start} ${end} ${exit} ${border} ${monthly} ${bonusPaid}`, settleFiniquito(input)));
          }
        }
      }
    }
  }
  return text(lines);
}

function terminationLines() {
  const lines: string[] = [];
  const spans = [
    ["2023-03-10", "2026-06-15"],
    ["2026-01-05", "2026-12-31"],
    ["2010-07-01", "2027-03-31"],
    ["2025-11-20", "2026-02-14"],
    ["2026-02-01", "2026-12-19"],
  ];
  for (const [start, end] of spans) {
    lines.push(line(`noticeDays ${start} ${end}`, noticeDays(start, end)));
    for (const reason of terminationReasons) {
      for (const notice of notices) {
        for (const fgts of [null, 18000]) {
          const input = { start, end, salary: 4200, variable: 300, reason, notice, fgts, expiredDays: 30, doubleDays: 10 };
          lines.push(compact(`termination ${start} ${end} ${reason} ${notice} ${fgts}`, settleTermination(input)));
        }
      }
    }
  }
  return text(lines);
}

function salaryLines() {
  const lines = [line("peruAfpRate", peruAfpRate)];
  const grosses: Record<CountrySalaryCode, number[]> = {
    PE: [0, 1130, 2500, 4500, 8000, 15000, 30000, 60000],
    MX: [0, 800, 7000, 12000, 25000, 50000, 100000, 200000, 500000],
    CO: [0, 1423500, 1750905, 3000000, 5000000, 6000000, 10000000, 20000000, 60000000],
    BR: [0, 1518, 2500, 3500, 5000, 6000, 6500, 7350, 8000, 10000, 20000],
    CL: [0, 500000, 1000000, 1400000, 3000000, 6000000, 9000000, 25000000],
    AR: [0, 100000, 1500000, 3200000, 3500000, 4000000, 4800000, 6000000, 9000000, 40000000],
    EC: [0, 482, 1000, 1500, 2000, 3000, 5000, 12000],
    UY: [0, 15000, 30000, 48048, 60000, 70000, 100000, 150000, 300000, 400000],
  };
  for (const [country, values] of Object.entries(grosses) as [CountrySalaryCode, number[]][]) {
    for (const grossMonthly of values) {
      if (country === "PE") {
        lines.push(compact(`PE ${grossMonthly} afp`, calculateSalary({ country, grossMonthly })));
        lines.push(compact(`PE ${grossMonthly} afp 12.5`, calculateSalary({ country, grossMonthly, pePension: "afp", peAfpPct: 12.5 })));
        lines.push(compact(`PE ${grossMonthly} onp`, calculateSalary({ country, grossMonthly, pePension: "onp" })));
      } else if (country === "MX") {
        lines.push(compact(`MX ${grossMonthly}`, calculateSalary({ country, grossMonthly })));
        lines.push(compact(`MX ${grossMonthly} 30`, calculateSalary({ country, grossMonthly, mxAguinaldoDays: 30 })));
      } else if (country === "AR") {
        lines.push(compact(`AR ${grossMonthly}`, calculateSalary({ country, grossMonthly })));
        lines.push(compact(`AR ${grossMonthly} family`, calculateSalary({ country, grossMonthly, spouse: true, children: 2, disabledChildren: 1 })));
        lines.push(compact(`AR ${grossMonthly} 2026-03-15`, calculateSalary({ country, grossMonthly, date: "2026-03-15" })));
      } else if (country === "EC") {
        lines.push(compact(`EC ${grossMonthly}`, calculateSalary({ country, grossMonthly })));
        lines.push(compact(`EC ${grossMonthly} 2 5000`, calculateSalary({ country, grossMonthly, ecDependents: 2, ecExpenses: 5000 })));
        lines.push(compact(`EC ${grossMonthly} disability 30000`, calculateSalary({ country, grossMonthly, ecDisability: true, ecExpenses: 30000 })));
        lines.push(compact(`EC ${grossMonthly} 2026-01-20`, calculateSalary({ country, grossMonthly, date: "2026-01-20" })));
      } else if (country === "UY") {
        lines.push(compact(`UY ${grossMonthly}`, calculateSalary({ country, grossMonthly })));
        lines.push(compact(`UY ${grossMonthly} family`, calculateSalary({ country, grossMonthly, spouse: true, children: 2, disabledChildren: 1 })));
        lines.push(compact(`UY ${grossMonthly} half 3000`, calculateSalary({ country, grossMonthly, children: 2, uyChildShare: childShares.half, uyOtherDeductions: 3000 })));
      } else {
        lines.push(compact(`${country} ${grossMonthly}`, calculateSalary({ country, grossMonthly })));
      }
    }
  }
  return text(lines);
}

function cardLines() {
  const lines: string[] = [];
  const plans: Plan[] = [{ times: 1 }, { times: 2 }, { fixed: 500 }];
  for (const country of cardCountries) {
    for (const rate of [0.45, 0.9]) {
      for (const balance of [0, 20, 300, 1000, 5000, 50000]) {
        lines.push(line(`minimum ${country} ${rate} ${balance}`, minimumFor({ country, balance, rate, limit: 20000, factor: 24, share: 0.01, floor: 25 }, balance)));
      }
      for (const plan of plans) {
        lines.push(line(`payoff ${country} ${rate} ${JSON.stringify(plan)}`, payOff({ country, balance: 12000, rate, limit: 30000, factor: 24, share: 0.01, floor: 25 }, plan)));
      }
    }
  }
  return text(lines);
}

function vatLines() {
  const lines = [line("countries", vatCountries)];
  for (const country of vatCountries) {
    const { rate, inPrice } = vat[country];
    lines.push(line(country, vat[country]));
    lines.push(line(`${country} add`, calculateVat(123456, rate, "add", inPrice)));
    lines.push(line(`${country} remove`, calculateVat(123456, rate, "remove", inPrice)));
  }
  return text(lines);
}

function procedureLines() {
  return text(procedureIds.map((id) => line(id, procedures[id])));
}

describe("outputs that depend on country data", () => {
  it("keeps every holiday and optional day from 1900 to 2199", async () => {
    await expect(holidayLines()).toMatchFileSnapshot(`${snapshots}/holidays.txt`);
  });

  it("keeps the SUNAT due dates", async () => {
    await expect(sunatLines()).toMatchFileSnapshot(`${snapshots}/sunat-due-dates.txt`);
  });

  it("keeps the Peruvian labor calculations", async () => {
    await expect(peruLaborLines()).toMatchFileSnapshot(`${snapshots}/peru-labor.txt`);
  });

  it("keeps the Mexican severance calculations", async () => {
    await expect(finiquitoLines()).toMatchFileSnapshot(`${snapshots}/finiquito.txt`);
  });

  it("keeps the Brazilian termination calculations", async () => {
    await expect(terminationLines()).toMatchFileSnapshot(`${snapshots}/termination.txt`);
  });

  it("keeps the salary calculations", async () => {
    await expect(salaryLines()).toMatchFileSnapshot(`${snapshots}/salary.txt`);
  });

  it("keeps the credit card minimum payments", async () => {
    await expect(cardLines()).toMatchFileSnapshot(`${snapshots}/credit-cards.txt`);
  });

  it("keeps the VAT rates", async () => {
    await expect(vatLines()).toMatchFileSnapshot(`${snapshots}/vat.txt`);
  });

  it("keeps the file rules of each procedure", async () => {
    await expect(procedureLines()).toMatchFileSnapshot(`${snapshots}/procedures.txt`);
  });
});
