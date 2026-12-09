import { choice, type Fields, numberText } from "~/lib/link-state";
import { type CountrySalaryCode, countrySalaryDefaults, mexicoAguinaldoDays, peruAfpRate } from "./logic";

export const countries: CountrySalaryCode[] = ["PE", "MX", "CO", "BR", "CL"];

export type Salary = { country: CountrySalaryCode; gross: string; pension: "afp" | "onp"; afp: string; days: string };

export const linkFields: Fields<Salary> = {
  country: choice(countries),
  gross: numberText(),
  pension: choice<Salary["pension"]>(["afp", "onp"]),
  afp: numberText(),
  days: numberText(),
};

export function startingSalary(country: CountrySalaryCode): Salary {
  return { country, gross: String(countrySalaryDefaults[country].sampleGross), pension: "afp", afp: String(peruAfpRate), days: String(mexicoAguinaldoDays) };
}

export function linkValues(salary: Salary): Partial<Salary> {
  const peru = salary.country === "PE";
  return {
    country: salary.country,
    gross: salary.gross,
    pension: peru ? salary.pension : undefined,
    afp: peru && salary.pension === "afp" ? salary.afp : undefined,
    days: salary.country === "MX" ? salary.days : undefined,
  };
}

export function salaryFrom(found: Partial<Salary>, fallback: CountrySalaryCode): Salary {
  return { ...startingSalary(found.country ?? fallback), ...found };
}
