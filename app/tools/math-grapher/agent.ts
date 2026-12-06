import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import { tryEvaluateMath } from "~/lib/math-eval";
import type { Lang } from "~/lib/paths";
import { definiteIntegral, findRoots, numericalDerivative } from "./logic";

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "evaluate_math_calculus",
      description: "Evaluate a scientific math expression or compute roots, derivative f'(x0), and definite integral of f(x).",
      input: {
        type: "object",
        properties: {
          expression: { type: "string", description: "Math expression, e.g. 'sin(x) + 0.25*x' or 'sqrt(144) + 2^5'." },
          x: { type: "number", description: "Optional value of x to evaluate f(x) and f'(x)." },
          integral_from: { type: "number" },
          integral_to: { type: "number" },
        },
        required: ["expression"],
      },
      readOnly: true,
      run: (input) => {
        const expr = typeof input.expression === "string" ? input.expression : "";
        if (!expr.trim()) return { error: "Send a math expression." };
        const x = typeof input.x === "number" ? input.x : undefined;
        const value = tryEvaluateMath(expr, x !== undefined ? { vars: { x } } : {});
        if (value === null) return { error: "Invalid mathematical expression or domain error." };
        return {
          value,
          ...(x !== undefined ? { derivative: numericalDerivative(expr, x, "rad") } : {}),
          ...(typeof input.integral_from === "number" && typeof input.integral_to === "number"
            ? { integral: definiteIntegral(expr, input.integral_from, input.integral_to, "rad") }
            : {}),
          ...(expr.includes("x") ? { roots_in_neg10_to_10: findRoots(expr, -10, 10, "rad") } : {}),
        };
      },
    },
  ];
}
