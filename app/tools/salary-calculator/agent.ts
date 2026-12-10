import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import { inputReader, localToday } from "~/lib/agent-input";
import type { Lang } from "~/lib/paths";
import { calculateSalary, childShares, countries } from "./logic";

const mostPeople = 99;

const shareOptions = [childShares.full, childShares.half];

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "calculate_net_salary_latam",
      description: `Estimate monthly net salary, statutory deductions, and annual bonuses for ${countries.join(", ")}. Each deduction has key, its name, and rate, the legal rate in percent when it has one. For AR, EC and UY each deduction carries its annual sum over the year's 12 months, and notes say what the figures leave out. AR: Ganancias is this month's withholding with ARCA's table for the month, lowered by a dependent spouse and children; notes say when contributions hit the minimum or maximum base. UY: children and a dependent spouse change FONASA and IRPF, and a note says when the pension contribution hits its cap. EC: the income tax is the year's tax by the SRI table, less the personal expenses rebate, split into monthly installments that a note describes. UY and EC give no annual bonuses, since the aguinaldo, salario vacacional, décimos and reserve fund are paid apart.`,
      input: {
        type: "object",
        properties: {
          country: { type: "string", enum: countries },
          gross_monthly: { type: "number" },
          spouse: { type: "boolean", default: false, description: "AR and UY: true for a dependent spouse or partner. In UY, only one with no health coverage of their own." },
          children: { type: "integer", minimum: 0, maximum: mostPeople, default: 0, description: "AR and UY: dependent children under 18." },
          disabled_children: {
            type: "integer",
            minimum: 0,
            maximum: mostPeople,
            default: 0,
            description: "AR and UY: dependent children with a disability, of any age. Count each child once.",
          },
          child_share: { type: "integer", enum: shareOptions, default: childShares.full, description: "UY only: percent of the child deduction taken, half when it is split with the other parent." },
          other_deductions: { type: "number", minimum: 0, default: 0, description: "UY only: other monthly IRPF deductions, like the Fondo de Solidaridad or a mortgage." },
          dependents: { type: "integer", minimum: 0, maximum: mostPeople, default: 0, description: "EC only: family dependents (cargas familiares), which raise the personal expenses cap." },
          personal_expenses: { type: "number", minimum: 0, default: 0, description: "EC only: projected personal expenses for the year, in USD." },
          disability: { type: "boolean", default: false, description: "EC only: true when the worker or a dependent has a disability or a catastrophic illness." },
        },
        required: ["country", "gross_monthly"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const country = read.choice("country", countries);
        const grossMonthly = read.amount("gross_monthly", 4500);
        const spouse = read.flag("spouse");
        const children = read.whole("children", 0, mostPeople, 0);
        const disabledChildren = read.whole("disabled_children", 0, mostPeople, 0);
        const uyChildShare = read.choice("child_share", shareOptions, childShares.full);
        const uyOtherDeductions = read.amount("other_deductions", 1000, 0);
        const ecDependents = read.whole("dependents", 0, mostPeople, 0);
        const ecExpenses = read.amount("personal_expenses", 5000, 0);
        const ecDisability = read.flag("disability");
        return (
          read.problem() ??
          calculateSalary({
            country,
            grossMonthly,
            date: localToday(),
            spouse,
            children,
            disabledChildren,
            uyChildShare,
            uyOtherDeductions,
            ecDependents,
            ecExpenses,
            ecDisability,
          })
        );
      },
    },
  ];
}
