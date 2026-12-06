import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { convertData, type DataFormat, detectFormat } from "./logic";

const formats = new Set<DataFormat>(["json", "yaml", "toml"]);

function asFormat(value: unknown): DataFormat | undefined {
  return typeof value === "string" && formats.has(value as DataFormat) ? (value as DataFormat) : undefined;
}

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "convert_data_format",
      description:
        "Converts structured data between JSON, YAML, and TOML. Auto-detects the input format when `from` is omitted. Returns { ok: true, from, to, output } or { ok: false, error, line? }.",
      input: {
        type: "object",
        properties: {
          text: { type: "string", description: "Source text in JSON, YAML, or TOML." },
          to: { enum: ["json", "yaml", "toml"], description: "Target format." },
          from: { enum: ["json", "yaml", "toml"], description: "Source format. Auto-detected if omitted." },
        },
        required: ["text", "to"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.text !== "string") return { error: "Pass the source text in text, as a string." };
        const to = asFormat(input.to);
        if (!to) return { error: 'Set to to "json", "yaml", or "toml".' };
        const from = input.from === undefined ? detectFormat(input.text) : asFormat(input.from);
        if (!from) return { error: 'Set from to "json", "yaml", or "toml", or omit it to auto-detect.' };
        const result = convertData(input.text, from, to);
        return result.ok ? { ok: true, from, to, output: result.output } : result;
      },
    },
  ];
}
