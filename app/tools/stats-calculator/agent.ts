import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { computeDescriptiveStats, computeLinearRegression } from "./logic";

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "descriptive_statistics",
      description: "Compute mean, median, mode, quartiles, variance, and standard deviation for a list of numbers.",
      input: {
        type: "object",
        properties: { values: { type: "array", items: { type: "number" } } },
        required: ["values"],
      },
      readOnly: true,
      run: (input) => {
        const nums = Array.isArray(input.values) ? input.values.map(Number).filter(Number.isFinite) : [];
        const stats = computeDescriptiveStats(nums);
        return stats ?? { error: "Provide at least one numeric value." };
      },
    },
    {
      name: "linear_regression",
      description: "Fit ordinary least-squares linear regression returning slope, intercept, Pearson r, and R².",
      input: {
        type: "object",
        properties: {
          points: {
            type: "array",
            items: { type: "object", properties: { x: { type: "number" }, y: { type: "number" } }, required: ["x", "y"] },
          },
        },
        required: ["points"],
      },
      readOnly: true,
      run: (input) => {
        const pts = Array.isArray(input.points) ? (input.points as Array<{ x: number; y: number }>) : [];
        const reg = computeLinearRegression(pts);
        return reg ?? { error: "Provide at least 2 numeric (x, y) points." };
      },
    },
  ];
}
