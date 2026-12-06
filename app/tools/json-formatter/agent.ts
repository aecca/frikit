import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import { formatJson, type Spacing } from "~/lib/json";
import { describeJsonError } from "~/lib/json-problems";
import type { Lang } from "~/lib/paths";

const indents: Record<string, Spacing> = { "2": "two", "4": "four", tab: "tab" };

const resultShape =
  "Returns { valid: true, json } with the new text, or { valid: false, line, column, problem, message } for the first error, where message explains it in the page's language.";

export function agentTools(_lang: Lang, messages: Messages): AgentTool[] {
  function run(input: Record<string, unknown>, spacing: Spacing) {
    if (typeof input.json !== "string") return { error: "Pass the JSON text in json, as a string." };
    const result = formatJson(input.json, spacing, input.sort_keys === true);
    if (result.valid) return { valid: true, json: result.text };
    const { line, column, problem } = result.error;
    return { valid: false, line, column, problem, message: describeJsonError(messages.jsonProblems, result.error) };
  }

  return [
    {
      name: "format_json",
      description: `Formats JSON text with indentation and checks that it is valid JSON. Numbers, escapes and key order stay exactly as written unless sort_keys is true. ${resultShape}`,
      input: {
        type: "object",
        properties: {
          json: { type: "string", description: "The JSON text." },
          indent: { enum: [2, 4, "tab"], default: 2, description: "Indent with 2 spaces, 4 spaces or a tab." },
          sort_keys: { type: "boolean", default: false, description: "Sort the keys of every object alphabetically." },
        },
        required: ["json"],
      },
      readOnly: true,
      run: (input) => {
        const spacing = indents[String(input.indent ?? 2)];
        if (!spacing) return { error: 'Set indent to 2, 4 or "tab", or leave it out.' };
        return run(input, spacing);
      },
    },
    {
      name: "minify_json",
      description: `Minifies JSON text, removing every space and line break outside strings, and checks that it is valid JSON. ${resultShape}`,
      input: {
        type: "object",
        properties: {
          json: { type: "string", description: "The JSON text." },
          sort_keys: { type: "boolean", default: false, description: "Sort the keys of every object alphabetically." },
        },
        required: ["json"],
      },
      readOnly: true,
      run: (input) => run(input, "none"),
    },
  ];
}
