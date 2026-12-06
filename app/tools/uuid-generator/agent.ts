import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { countRange, formatUuid, generateUuids, isCount, versions } from "./logic";

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "generate_uuids",
      description: `Generates random UUIDs with the browser's secure random source: version 4 (random) or version 7 (starts with the current time, so they sort by creation, as RFC 9562 defines). Returns { version, uuids }, from ${countRange.min} to ${countRange.max} at once, lowercase with hyphens unless asked otherwise.`,
      input: {
        type: "object",
        properties: {
          version: { enum: [...versions], default: "v4", description: "v4 for random UUIDs, v7 for time-ordered ones." },
          count: {
            type: "integer",
            minimum: countRange.min,
            maximum: countRange.max,
            default: 1,
            description: "How many UUIDs to generate.",
          },
          uppercase: { type: "boolean", default: false, description: "Write the letters in uppercase." },
          hyphens: { type: "boolean", default: true, description: "Keep the hyphens between the groups." },
        },
      },
      readOnly: true,
      run: (input) => {
        const version = input.version ?? "v4";
        if (version !== "v4" && version !== "v7") return { error: 'Set version to "v4" or "v7", or leave it out.' };
        const count = input.count ?? 1;
        if (typeof count !== "number" || !isCount(count)) {
          return { error: `Set count to a whole number from ${countRange.min} to ${countRange.max}.` };
        }
        if (input.uppercase !== undefined && typeof input.uppercase !== "boolean") {
          return { error: "Set uppercase to true or false, or leave it out." };
        }
        if (input.hyphens !== undefined && typeof input.hyphens !== "boolean") {
          return { error: "Set hyphens to true or false, or leave it out." };
        }
        const format = { uppercase: input.uppercase === true, hyphens: input.hyphens !== false };
        return { version, uuids: generateUuids(version, count).map((uuid) => formatUuid(uuid, format)) };
      },
    },
  ];
}
