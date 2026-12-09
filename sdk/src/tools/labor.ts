import es from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import { agentTools as ctsTools } from "~/tools/cts-calculator/agent";
import { agentTools as finiquitoTools } from "~/tools/finiquito-calculator/agent";
import { agentTools as gratificationTools } from "~/tools/gratification-calculator/agent";
import { agentTools as salaryTools } from "~/tools/salary-calculator/agent";
import { agentTools as settlementTools } from "~/tools/settlement-calculator/agent";
import { agentTools as terminationTools } from "~/tools/termination-calculator/agent";
import type { JsonSchema, ToolSpec } from "../contract";
import { date, flag, list, nullable, number, object, text, whole } from "./schema";
import { fromWebTool, specFields } from "./web-tool";

const span = object({ years: whole, months: whole, days: whole });
const daysAndAmount = object({ days: whole, amount: number });

function laborTool([web]: AgentTool[], tool: string, title: string, output: Record<string, JsonSchema>): ToolSpec {
  return fromWebTool(web, specFields(tool, title, object(output)));
}

export const laborTools = [
  laborTool(salaryTools("es", es), "salary-calculator", "Estimate net salary in Latin America", {
    country: { enum: ["PE", "MX", "CO", "BR", "CL"] },
    currency: text,
    grossMonthly: number,
    netMonthly: number,
    totalDeductions: number,
    effectiveDiscountPct: number,
    deductions: list(object({ key: text, amount: number, pct: number })),
    annualGross: number,
    annualNet: number,
    annualBonuses: number,
    bonusBreakdownLabel: text,
  }),
  laborTool(ctsTools("es"), "cts-calculator", "Work out Peru's CTS deposit", {
    deposit: { enum: ["may", "november"] },
    year: whole,
    periodStart: date,
    periodEnd: date,
    payBy: date,
    months: whole,
    days: whole,
    owed: flag,
    gratification: number,
    gratificationSixth: number,
    familyAllowanceAmount: number,
    computablePay: number,
    forMonths: number,
    forDays: number,
    total: number,
  }),
  laborTool(gratificationTools("es"), "gratification-calculator", "Work out Peru's gratificación", {
    payment: { enum: ["july", "december"] },
    year: whole,
    semesterStart: date,
    semesterEnd: date,
    payBy: date,
    months: whole,
    familyAllowanceAmount: number,
    computablePay: number,
    gratification: number,
    bonusRate: number,
    bonus: number,
    total: number,
  }),
  laborTool(settlementTools("es"), "settlement-calculator", "Work out a final settlement in Peru", {
    start: date,
    end: date,
    service: span,
    eligible: flag,
    probation: flag,
    familyAllowanceAmount: number,
    computablePay: number,
    cts: object({ amount: number, months: whole, days: whole, gratificationSixth: number }),
    previousCts: nullable(object({ deposit: { enum: ["may", "november"] }, year: whole, payBy: date, amount: number })),
    gratification: object({ amount: number, months: whole, bonus: number }),
    julyGratification: nullable(object({ amount: number, bonus: number })),
    vacation: object({ amount: number, months: whole, days: whole }),
    unusedVacation: daysAndAmount,
    expiredVacation: daysAndAmount,
    severance: number,
    bonusRate: number,
    pendingPayment: { enum: ["july", "december", "may", "november", null] },
    total: number,
  }),
  laborTool(finiquitoTools("es"), "finiquito-calculator", "Work out a finiquito in Mexico", {
    start: date,
    end: date,
    service: object({ years: whole, days: whole }),
    dailyWage: number,
    integratedDailyWage: number,
    unpaidWages: daysAndAmount,
    aguinaldo: daysAndAmount,
    vacation: object({ days: number, amount: number }),
    unusedVacation: daysAndAmount,
    vacationPremium: number,
    seniorityPremium: object({ amount: number, dailyBase: number, capped: flag }),
    threeMonthsPay: number,
    twentyDaysPerYear: number,
    total: number,
  }),
  laborTool(terminationTools("es"), "termination-calculator", "Work out termination pay in Brazil", {
    start: date,
    end: date,
    service: span,
    projectedEnd: date,
    salaryBalance: daysAndAmount,
    noticePay: object({ days: number, amount: number }),
    fullNoticeDays: whole,
    thirteenthSalary: list(object({ year: whole, months: whole, amount: number })),
    vacation: object({ months: whole, amount: number }),
    expiredVacation: object({ days: whole, doubledDays: whole, amount: number }),
    fgtsFine: object({ rate: number, amount: number, missingBalance: flag }),
    noticeDeduction: number,
    total: number,
  }),
];
