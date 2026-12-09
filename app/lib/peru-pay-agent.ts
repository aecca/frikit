import { type InputReader, nextYear } from "./agent-input";
import { type Health, regimes } from "./peru-labor";

export const healths: readonly Health[] = ["essalud", "eps"];

export const firstCoveredYear = 2023;

export const coverage = `from ${firstCoveredYear} to next year only: the family allowance is 10 % of the minimum wage, and future raises aren't known`;

export const payProperties = {
  salary: { type: "number", minimum: 0, description: "Gross monthly salary in soles (S/), before deductions, like 2500." },
  familyAllowance: {
    type: "boolean",
    default: false,
    description: "true if the worker gets the family allowance (asignación familiar), 10 % of the minimum wage.",
  },
  variablePay: {
    type: "number",
    minimum: 0,
    default: 0,
    description:
      "Average monthly overtime and commissions in soles: add up the 6 months and divide by 6. It only counts if they were paid in at least 3 of those months.",
  },
  regime: {
    type: "string",
    enum: regimes,
    default: "general",
    description:
      "The company's labor regime: general (every company not registered in REMYPE), small (a small business in REMYPE: CTS and gratificación are halved) or micro (a micro business in REMYPE: no CTS or gratificación).",
  },
};

export const healthProperty = {
  type: "string",
  enum: healths,
  default: "essalud",
  description: "The worker's health insurance: essalud (EsSalud, the extraordinary bonus is 9 %) or eps (a private EPS, the bonus is 6.75 %).",
};

export function yearProperty(description: string) {
  return { type: "integer", minimum: firstCoveredYear, maximum: nextYear(), description };
}

export function readHalf<Half extends string>(read: InputReader, input: Record<string, unknown>, name: string, halves: readonly Half[]) {
  if (input[name] === undefined && input.year === undefined) return null;
  if (input[name] === undefined || input.year === undefined) {
    read.fail(`Send ${name} and year together, like ${halves[halves.length - 1]} and 2026, or leave both out for the next ${name}.`, null);
  }
  return { half: read.choice(name, halves), year: read.whole("year", firstCoveredYear, nextYear()) };
}

export function readPay(read: InputReader) {
  return {
    salary: read.amount("salary", 2500),
    family: read.flag("familyAllowance"),
    variable: read.amount("variablePay", 300, 0),
    regime: read.choice("regime", regimes, "general"),
  };
}
