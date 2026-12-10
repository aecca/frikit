import { choice, type Fields, flag, numberText } from "~/lib/link-state";
import { type CountrySalaryCode, countries, countrySalaryDefaults, mexicoAguinaldoDays, noFamily, noLoads, noOtherDeductions, peruAfpRate } from "./logic";

export { countries };

export const shares = ["full", "half"] as const;

export type Share = (typeof shares)[number];

export type Salary = {
  country: CountrySalaryCode;
  gross: string;
  pension: "afp" | "onp";
  afp: string;
  days: string;
  spouse: boolean;
  children: string;
  disabled: string;
  share: Share;
  other: string;
  dependents: string;
  expenses: string;
  disability: boolean;
};

export const linkFields: Fields<Salary> = {
  country: choice(countries),
  gross: numberText(),
  pension: choice<Salary["pension"]>(["afp", "onp"]),
  afp: numberText(),
  days: numberText(),
  spouse: flag,
  children: numberText(),
  disabled: numberText(),
  share: choice(shares),
  other: numberText(),
  dependents: numberText(),
  expenses: numberText(),
  disability: flag,
};

export function startingSalary(country: CountrySalaryCode): Salary {
  return {
    country,
    gross: String(countrySalaryDefaults[country].sampleGross),
    pension: "afp",
    afp: String(peruAfpRate),
    days: String(mexicoAguinaldoDays),
    spouse: noFamily.spouse,
    children: String(noFamily.children),
    disabled: String(noFamily.disabledChildren),
    share: "full",
    other: String(noOtherDeductions),
    dependents: String(noLoads.dependents),
    expenses: String(noLoads.expenses),
    disability: noLoads.disability,
  };
}

export const startingSalaries = Object.fromEntries(countries.map((country) => [country, startingSalary(country)])) as Record<CountrySalaryCode, Salary>;

export function linkValues(salary: Salary): Partial<Salary> {
  const { country } = salary;
  const peru = country === "PE";
  const family = country === "AR" || country === "UY";
  const uruguay = country === "UY";
  const ecuador = country === "EC";
  return {
    country,
    gross: salary.gross,
    pension: peru ? salary.pension : undefined,
    afp: peru && salary.pension === "afp" ? salary.afp : undefined,
    days: country === "MX" ? salary.days : undefined,
    spouse: family ? salary.spouse : undefined,
    children: family ? salary.children : undefined,
    disabled: family ? salary.disabled : undefined,
    share: uruguay ? salary.share : undefined,
    other: uruguay ? salary.other : undefined,
    dependents: ecuador ? salary.dependents : undefined,
    expenses: ecuador ? salary.expenses : undefined,
    disability: ecuador ? salary.disability : undefined,
  };
}

export function salaryFrom(found: Partial<Salary>, fallback: CountrySalaryCode): Salary {
  return { ...startingSalary(found.country ?? fallback), ...found };
}
