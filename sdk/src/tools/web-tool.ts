import type { AgentTool } from "~/lib/agent";
import { FrikitError, type ToolSpec } from "../contract";

type Extra = Pick<ToolSpec, "version" | "tool" | "title" | "output" | "needs" | "limits">;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function fromWebTool(web: AgentTool, extra: Extra): ToolSpec {
  return {
    ...extra,
    name: web.name,
    description: web.description,
    input: web.input ?? { type: "object", properties: {} },
    writesFiles: false,
    run: async (input, context) => {
      const result = await web.run(input, context.signal);
      if (!isRecord(result)) throw new FrikitError("failed", `${web.name} returned no result.`);
      if (typeof result.error === "string") throw new FrikitError("invalid_input", result.error);
      return result;
    },
  };
}
