import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { matrixDeterminant, matrixInverse, solveLinearSystem, solveQuadratic } from "./logic";

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "solve_quadratic",
      description: "Solve ax^2 + bx + c = 0 returning real or complex roots, discriminant, and vertex.",
      input: {
        type: "object",
        properties: { a: { type: "number" }, b: { type: "number" }, c: { type: "number" } },
        required: ["a", "b", "c"],
      },
      readOnly: true,
      run: (input) => solveQuadratic(Number(input.a) || 0, Number(input.b) || 0, Number(input.c) || 0),
    },
    {
      name: "solve_linear_system",
      description: "Solve Ax = b and compute determinant / inverse of square matrix A.",
      input: {
        type: "object",
        properties: {
          matrix_a: { type: "array", items: { type: "array", items: { type: "number" } } },
          vector_b: { type: "array", items: { type: "number" } },
        },
        required: ["matrix_a", "vector_b"],
      },
      readOnly: true,
      run: (input) => {
        const a = Array.isArray(input.matrix_a) ? (input.matrix_a as number[][]) : [];
        const b = Array.isArray(input.vector_b) ? (input.vector_b as number[]) : [];
        return {
          system: solveLinearSystem(a, b),
          determinant: matrixDeterminant(a),
          inverse: matrixInverse(a),
        };
      },
    },
  ];
}
