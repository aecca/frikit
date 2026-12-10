import { describe, expect, it, vi } from "vitest";
import es from "~/i18n/es";
import { localToday } from "~/lib/agent-input";
import { agentTools } from "./agent";
import { calculateSalary } from "./logic";

vi.hoisted(() => vi.setSystemTime(new Date("2026-12-08T12:00:00Z")));

const [salary] = agentTools("es", es);

function run(input: Record<string, unknown>) {
  return salary.run(input, new AbortController().signal);
}

describe("calculate_net_salary_latam", () => {
  it("gives what the page works out for the country", () => {
    expect(run({ country: "PE", gross_monthly: 5000 })).toEqual(calculateSalary({ country: "PE", grossMonthly: 5000 }));
    expect(run({ country: "CO", gross_monthly: 6_000_000 })).toEqual(calculateSalary({ country: "CO", grossMonthly: 6_000_000 }));
    expect(run({ country: "AR", gross_monthly: 6_000_000, spouse: true, children: 2, disabled_children: 1 })).toEqual(
      calculateSalary({ country: "AR", grossMonthly: 6_000_000, date: localToday(), spouse: true, children: 2, disabledChildren: 1 }),
    );
    expect(run({ country: "UY", gross_monthly: 100_000, spouse: true, children: 1, child_share: 50, other_deductions: 2000 })).toEqual(
      calculateSalary({ country: "UY", grossMonthly: 100_000, date: localToday(), spouse: true, children: 1, uyChildShare: 50, uyOtherDeductions: 2000 }),
    );
    expect(run({ country: "EC", gross_monthly: 3000, dependents: 2, personal_expenses: 5000, disability: true })).toEqual(
      calculateSalary({ country: "EC", grossMonthly: 3000, date: localToday(), ecDependents: 2, ecExpenses: 5000, ecDisability: true }),
    );
  });

  it("names the countries it knows", () => {
    expect(salary.description).toContain("PE, MX, CO, AR, CL, EC, BR, UY");
    expect(salary.input?.properties).toHaveProperty("country.enum", ["PE", "MX", "CO", "AR", "CL", "EC", "BR", "UY"]);
  });

  it("explains what to fix instead of guessing", () => {
    expect(run({ country: "VE", gross_monthly: 5000 })).toEqual({ error: "Set country to one of PE, MX, CO, AR, CL, EC, BR, UY." });
    expect(run({ country: "PE", gross_monthly: "5000" })).toEqual({
      error: "Send gross_monthly as a number from 0 to under 1,000,000,000, like 4500.",
    });
    expect(run({ country: "AR", gross_monthly: 5000, children: 1.5 })).toEqual({ error: "Send children as a whole number from 0 to 99, or leave it out." });
    expect(run({ country: "AR", gross_monthly: 5000, spouse: "yes" })).toEqual({ error: "Set spouse to true or false, or leave it out." });
    expect(run({ country: "UY", gross_monthly: 5000, child_share: 75 })).toEqual({ error: "Set child_share to one of 100, 50, or leave it out." });
    expect(run({ country: "EC", gross_monthly: 5000, personal_expenses: -1 })).toEqual({
      error: "Send personal_expenses as a number from 0 to under 1,000,000,000, like 5000, or leave it out.",
    });
  });
});
