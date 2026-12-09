import { describe, expect, it } from "vitest";
import es from "~/i18n/es";
import { agentTools } from "./agent";
import { calculateSalary } from "./logic";

const [salary] = agentTools("es", es);

function run(input: Record<string, unknown>) {
  return salary.run(input, new AbortController().signal);
}

describe("calculate_net_salary_latam", () => {
  it("gives what the page works out for the country", () => {
    expect(run({ country: "PE", gross_monthly: 5000 })).toEqual(calculateSalary({ country: "PE", grossMonthly: 5000 }));
    expect(run({ country: "CO", gross_monthly: 6_000_000 })).toEqual(calculateSalary({ country: "CO", grossMonthly: 6_000_000 }));
  });

  it("explains what to fix instead of guessing", () => {
    expect(run({ country: "AR", gross_monthly: 5000 })).toEqual({ error: "Set country to one of PE, MX, CO, BR, CL." });
    expect(run({ country: "PE", gross_monthly: "5000" })).toEqual({
      error: "Send gross_monthly as a number from 0 to under 1,000,000,000, like 4500.",
    });
  });
});
