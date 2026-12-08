import { agentTools } from "~/tools/ruc/agent";
import { fromWebTool } from "./web-tool";

const [web] = agentTools();

export const checkRuc = fromWebTool(web, {
  version: "1.0.0",
  tool: "ruc",
  title: "Check Peru RUC numbers",
  needs: [],
  limits: { timeoutMs: 10_000, maxItems: 5000 },
  output: {
    type: "object",
    properties: {
      validCount: { type: "integer" },
      invalidCount: { type: "integer" },
      results: {
        type: "array",
        items: {
          type: "object",
          properties: {
            number: { type: "string" },
            valid: { type: "boolean" },
            ruc: { type: "string" },
            kind: { enum: ["company", "person", "other"] },
            dni: { type: "string" },
            problem: { enum: ["characters", "length", "prefix", "checkDigit"] },
          },
          required: ["number", "valid"],
        },
      },
    },
    required: ["validCount", "invalidCount", "results"],
  },
});
