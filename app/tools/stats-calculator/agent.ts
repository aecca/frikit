import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { regress, summarize } from "./logic";

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "descriptive_statistics",
      description:
        "Compute what Excel's descriptive statistics gives for a list of numbers: mean, median, mode, sample and population variance and standard deviation, standard error, skewness, kurtosis, quartiles (QUARTILE.INC), range, sum and count. Values that need more data come back as null.",
      input: {
        type: "object",
        properties: { values: { type: "array", items: { type: "number" } } },
        required: ["values"],
      },
      readOnly: true,
      run: (input) => {
        const values = Array.isArray(input.values) ? input.values.map(Number).filter(Number.isFinite) : [];
        return summarize(values) ?? { error: "Provide at least one numeric value." };
      },
    },
    {
      name: "linear_regression",
      description:
        "Fit an ordinary least-squares line y = intercept + slope·x. Returns each coefficient with its standard error, t statistic, two-tailed p-value and 95% confidence interval, plus r, R², adjusted R², the standard error of the estimate, F and the residuals. r and R² are null when every y is equal.",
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
        const points = Array.isArray(input.points)
          ? (input.points as { x: unknown; y: unknown }[])
              .map((point) => ({ x: Number(point?.x), y: Number(point?.y) }))
              .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
          : [];
        const result = regress(points);
        if (result === "count") return { error: "Provide at least 2 numeric (x, y) points." };
        if (result === "flatX") return { error: "All x values are equal, so no line can be fitted." };
        return result;
      },
    },
  ];
}
