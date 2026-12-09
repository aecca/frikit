import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import { inputReader } from "~/lib/agent-input";
import type { Lang } from "~/lib/paths";
import { calculateSalary, type CountrySalaryCode } from "./logic";

const countries: readonly CountrySalaryCode[] = ["PE", "MX", "CO", "BR", "CL"];

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "calculate_net_salary_latam",
      description: "Estimate monthly net salary, statutory deductions, and annual bonuses for PE, MX, CO, BR, or CL.",
      input: {
        type: "object",
        properties: {
          country: { type: "string", enum: countries },
          gross_monthly: { type: "number" },
        },
        required: ["country", "gross_monthly"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const country = read.choice("country", countries);
        const grossMonthly = read.amount("gross_monthly", 4500);
        return read.problem() ?? calculateSalary({ country, grossMonthly });
      },
    },
  ];
}
