import { AjvJsonSchemaValidator } from "@modelcontextprotocol/server/validators/ajv";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { allMessages } from "~/i18n/all.server";
import { agentTools as holidayTools } from "~/tools/public-holidays/agent";
import { agentTools as vatTools } from "~/tools/vat-calculator/agent";
import { FrikitError, type JsonSchema } from "../contract";
import { createFrikit, type Frikit } from "../index";

const calls: [string, Record<string, unknown>][] = [
  ["check_peru_ruc", { numbers: ["20131312955", "10-4625-8473-1", "20131312956", "abc"] }],
  ["check_mexico_rfc", { numbers: ["GODE561231GR8", "CTR140305K79", "XAXX010101000", "GODE561231GR9"] }],
  ["check_mexico_curp", { numbers: ["HEGG560427MVZRRL04", "MAKS000229MNERMFA2", "HEGG560427MVZRRL05"] }],
  ["check_mexico_clabe", { numbers: ["012180004040404062", "012180004040404063"] }],
  ["check_argentina_cuit", { numbers: ["20-12345678-6", "40-12345678-6"] }],
  ["check_argentina_cbu", { numbers: ["0110599520000038632921", "0000079600000123456784", "0000000000000000000000"] }],
  ["check_chile_rut", { numbers: ["12.345.678-5", "12.345.678-K"] }],
  ["check_colombia_nit", { numbers: ["800.197.268-4", "800197268", "800197268-5"] }],
  ["check_brazil_cpf", { numbers: ["123.456.789-09", "111.111.111-11"] }],
  ["check_brazil_cnpj", { numbers: ["12.345.678/0001-95", "12.ABC.345/01DE-35", "12.345.678/0001-96"] }],
  ["check_ecuador_id", { numbers: ["1714307103", "1792060346001", "1760001550001", "9999999999999", "3005123454", "1714307104"] }],
  ["check_uruguay_id", { numbers: ["1.234.567-2", "1.234.567-3"] }],
  ["count_business_days", { country: "pe", from: "2026-07-01", to: "2026-07-31", skipOptionalDaysOff: true }],
  ["count_business_days", { country: "co", from: "2026-01-01", to: "2026-01-31", saturdays: true }],
  ["count_business_days", { country: "ar", from: "2031-01-01", to: "2031-01-31" }],
  ["add_business_days", { country: "mx", start: "2026-12-18", days: 10 }],
  ["add_business_days", { country: "br", start: "2026-03-02", days: 5, direction: "before", lang: "pt" }],
  ["list_public_holidays", { country: "pe", year: 2026 }],
  ["list_public_holidays", { country: "co", year: 2026, lang: "en" }],
  ["list_sunat_due_dates", { lastDigit: 7 }],
  ["list_sunat_due_dates", { goodTaxpayer: true, year: 2027 }],
  ["calculate_vat", { amount: 100, mode: "add", country: "pe" }],
  ["calculate_vat", { amount: 113, mode: "remove", country: "bo", lang: "en" }],
  ["calculate_vat", { amount: 50, mode: "add", rate: 10 }],
  ["list_vat_rates", {}],
  ["calculate_peru_fee_receipt", { amount: 2500 }],
  ["calculate_peru_fee_receipt", { amount: 2300, from: "net", suspended: true }],
  ["calculate_credit_card_minimum_payment", { country: "MX", balance: 20000, annualRate: 45, creditLimit: 50000, fixedPayment: 2000 }],
  ["calculate_credit_card_minimum_payment", { country: "PE", balance: 5000, annualRate: 60 }],
  ["calculate_net_salary_latam", { country: "PE", gross_monthly: 4500 }],
  ["calculate_net_salary_latam", { country: "MX", gross_monthly: 25000 }],
  ["calculate_net_salary_latam", { country: "CO", gross_monthly: 3500000 }],
  ["calculate_net_salary_latam", { country: "BR", gross_monthly: 6000 }],
  ["calculate_net_salary_latam", { country: "CL", gross_monthly: 1200000 }],
  ["calculate_net_salary_latam", { country: "AR", gross_monthly: 6000000, spouse: true, children: 2 }],
  ["calculate_net_salary_latam", { country: "AR", gross_monthly: 3500000 }],
  ["calculate_net_salary_latam", { country: "UY", gross_monthly: 300000, children: 1, child_share: 50, other_deductions: 2000 }],
  ["calculate_net_salary_latam", { country: "EC", gross_monthly: 3000, personal_expenses: 6000 }],
  ["calculate_peru_cts", { salary: 2500, familyAllowance: true, deposit: "may", year: 2026 }],
  ["calculate_peru_gratification", { salary: 2500, payment: "december", year: 2026, health: "eps" }],
  ["calculate_peru_settlement", { start: "2024-03-01", end: "2026-11-10", salary: 3000, reason: "dismissal", unusedVacationDays: 10, expiredVacationDays: 5 }],
  ["calculate_peru_settlement", { start: "2024-03-01", end: "2026-07-10", salary: 3000, familyAllowance: true }],
  ["calculate_peru_settlement", { start: "2026-09-01", end: "2026-10-15", salary: 2000 }],
  ["calculate_mexico_finiquito", { start: "2020-01-15", end: "2026-06-30", monthlySalary: 15000, exit: "constructive", unusedVacationDays: 4, unpaidDays: 10 }],
  ["calculate_brazil_termination", { start: "2023-02-01", end: "2026-09-10", salary: 4000, fgtsBalance: 12000, expiredVacationDays: 30, doubledVacationDays: 10 }],
  ["calculate_brazil_termination", { start: "2025-12-01", end: "2026-01-20", salary: 3000, reason: "resignation" }],
  ["calculate_colombia_settlement", { start: "2023-06-16", end: "2026-12-15", salary: 4000000, dismissed: true, unpaidDays: 15, vacationDaysTaken: 40 }],
  ["calculate_colombia_settlement", { start: "2026-02-01", end: "2026-08-15", salary: 1750905, dismissed: true, contract: "fixed", agreedEnd: "2027-01-31" }],
  ["calculate_chile_finiquito", { start: "2019-04-01", end: "2026-11-30", salary: 1200000, otherMonthlyPay: 300000, pendingVacationDays: 5 }],
  ["calculate_chile_finiquito", { start: "2024-01-08", end: "2026-10-30", salary: 900000, cause: "misconduct", courtFoundUnjustified: true, noPlausibleMotive: true, uf: 41247.63 }],
  ["calculate_brazil_13th_salary", { salary: 6000, variablePay: 500, dependents: 1 }],
  ["calculate_brazil_13th_salary", { salary: 3000, start: "2026-06-10" }],
  ["calculate_brazil_vacation_pay", { salary: 8000, soldDays: 10, advanceThirteenth: true, start: "2027-01-04" }],
  ["calculate_brazil_vacation_pay", { salary: 3000, absences: 10 }],
  ["calculate_ecuador_decimos", { bonus: "thirteenth", monthlyPay: 800, start: "2026-03-15" }],
  ["calculate_ecuador_decimos", { bonus: "fourteenth", region: "costa", mode: "monthly" }],
  ["calculate_ecuador_decimos", { bonus: "fourteenth", start: "2027-09-01" }],
  ["calculate_ecuador_settlement", { start: "2019-02-18", end: "2026-12-07", salary: 1200, variablePay: 150, reason: "dismissal", region: "costa", bonusPayment: "accumulated", unusedVacationDays: 10 }],
  ["calculate_ecuador_settlement", { start: "2026-01-10", end: "2026-04-20", salary: 600, reason: "abandonment" }],
  ["calculate_vacation_pay", { country: "AR", start: "2019-03-01", year: 2026, monthlySalary: 1500000 }],
  ["calculate_vacation_pay", { country: "AR", start: "2026-07-10", monthlySalary: 1000000, daysPerWeek: 6 }],
  ["calculate_vacation_pay", { country: "MX", start: "2020-01-20", year: 2027, monthlySalary: 30000, vacationPremiumRate: 50 }],
  ["calculate_vacation_pay", { country: "UY", start: "2015-06-01", monthlySalary: 90000, children: 2, spouse: true }],
  ["calculate_vacation_pay", { country: "UY", start: "2022-01-01", year: 2025, payKind: "daily", dailyWage: 1500, daysPerWeek: 3 }],
  ["calculate_vacation_pay", { country: "UY", start: "2026-03-15", payKind: "daily", dailyWage: 1500, workedDays: 140.5 }],
  ["calculate_argentina_settlement", { start: "2019-03-01", end: "2026-04-15", monthlySalary: 1500000, bestSalary: 1600000, agreementCap: 1000000 }],
  ["calculate_argentina_settlement", { start: "2026-07-01", end: "2026-11-20", monthlySalary: 1000000, reason: "resignation", pendingVacationDays: 3 }],
  ["calculate_uruguay_settlement", { start: "2024-03-01", end: "2026-06-10", monthlySalary: 45000, variablePay: 5000, special: "pregnancy", children: 1, pendingLeaveDays: 4 }],
  ["calculate_uruguay_settlement", { start: "2023-06-01", end: "2026-12-05", payKind: "daily", dailyWage: 1500, daysPerWeek: 5, reason: "misconduct", spouse: true, monthDays: 4 }],
  ["calculate_uruguay_settlement", { start: "2025-02-10", end: "2026-05-31", payKind: "daily", dailyWage: 1200, domestic: true, incidences: "none" }],
  ["calculate_aguinaldo", { country: "AR", salary: 1500000, start: "2026-08-15" }],
  ["calculate_aguinaldo", { country: "AR", payment: "june", year: 2026, salary: 1200000, end: "2026-04-30" }],
  ["calculate_aguinaldo", { country: "MX", salary: 15000, aguinaldoDays: 20, start: "2026-03-01" }],
  ["calculate_aguinaldo", { country: "UY", salary: 50000, start: "2026-08-15" }],
  ["calculate_aguinaldo", { country: "UY", payment: "june", year: 2026, payKind: "daily", dailyWage: 2000, daysPerWeek: 6, end: "2026-04-30" }],
  ["calculate_aguinaldo", { country: "UY", payKind: "daily", dailyWage: 1500, workedDays: 130 }],
];

const ownTools = ["read_invoice_xml", "compress_pdf", "find_tools"];
const validator = new AjvJsonSchemaValidator();
const signal = new AbortController().signal;

let frikit: Frikit;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 8, 12));
  frikit = await createFrikit();
});

afterAll(async () => {
  await frikit.close();
  vi.useRealTimers();
});

function closedValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(closedValue);
  if (typeof value !== "object" || value === null) return value;
  return closed(Object.fromEntries(Object.entries(value)));
}

function closed(schema: JsonSchema): JsonSchema {
  const copy = Object.fromEntries(Object.entries(schema).map(([key, value]) => [key, closedValue(value)]));
  return "properties" in copy ? { ...copy, additionalProperties: false } : copy;
}

function outputOf(name: string) {
  const tool = frikit.tools().find((candidate) => candidate.name === name);
  if (!tool) throw new Error(`There is no tool named ${name}.`);
  return tool.output;
}

async function failure(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(FrikitError);
  return error as FrikitError;
}

describe("tools built from frikit pages", () => {
  it("are all run below", () => {
    const pageTools = frikit
      .tools()
      .map((tool) => tool.name)
      .filter((name) => !ownTools.includes(name));
    expect(new Set(calls.map(([name]) => name))).toEqual(new Set(pageTools));
  });

  it.each(calls)("%s returns only what its output schema describes, for %j", async (name, input) => {
    const result = await frikit.run(name, input);
    expect(validator.getValidator(closed(outputOf(name)))(result).errorMessage).toBeUndefined();
  });

  it("run the page's tool in the language asked, and only take es, pt or en", async () => {
    const [holidays] = holidayTools("pt");
    const input = { country: "br", year: 2026 };
    expect(await frikit.run("list_public_holidays", { ...input, lang: "pt" })).toEqual(await holidays.run(input, signal));
    const [, rates] = vatTools("en", allMessages.en);
    expect(await frikit.run("list_vat_rates", { lang: "en" })).toEqual({ rates: await rates.run({}, signal) });
    const wrong = await failure(frikit.run("calculate_vat", { amount: 1, mode: "add", rate: 18, lang: "fr" }));
    expect(wrong.code).toBe("invalid_input");
    const inputs = new Map(frikit.tools().map((tool) => [tool.name, tool.input.properties]));
    expect(inputs.get("count_business_days")).toHaveProperty("lang.enum", ["es", "pt", "en"]);
    expect(inputs.get("calculate_peru_cts")).not.toHaveProperty("lang");
  });

  it("pass on the page's explanation of a wrong input", async () => {
    const missing = await failure(frikit.run("calculate_peru_cts", {}));
    expect(missing.code).toBe("invalid_input");
    expect(missing.message).toBe("Send salary as a number from 0 to under 1,000,000,000, like 2500.");
    expect((await failure(frikit.run("list_sunat_due_dates", { lastDigit: 12 }))).code).toBe("invalid_input");
  });

  it("show up in find_tools next to their page", async () => {
    const { tools } = await frikit.run("find_tools", {});
    const pages = tools as { id: string; here: string[] }[];
    for (const tool of frikit.tools().filter((candidate) => !ownTools.includes(candidate.name))) {
      expect(pages.find((page) => page.id === tool.tool)?.here, tool.name).toContain(tool.name);
    }
  });
});
