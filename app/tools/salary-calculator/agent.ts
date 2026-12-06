import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { calculateSalary, type CountrySalaryCode } from "./logic";

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "calculate_net_salary_latam",
      description: "Estimate monthly net salary, statutory deductions, and annual bonuses for PE, MX, CO, BR, or CL.",
      input: {
        type: "object",
        properties: {
          country: { type: "string", enum: ["PE", "MX", "CO", "BR", "CL"] },
          gross_monthly: { type: "number" },
        },
        required: ["country", "gross_monthly"],
      },
      readOnly: true,
      run: (input) =>
        calculateSalary({
          country: (input.country as CountrySalaryCode) || "PE",
          grossMonthly: Number(input.gross_monthly) || 0,
        }),
    },
  ];
}
