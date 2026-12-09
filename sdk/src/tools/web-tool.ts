import { allMessages } from "~/i18n/all.server";
import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import { byLang, type Lang, langs } from "~/lib/paths";
import { FrikitError, type JsonSchema, type Limits, type ToolSpec } from "../contract";

type Extra = Pick<ToolSpec, "version" | "tool" | "title" | "output" | "needs" | "limits">;

export function specFields(tool: string, title: string, output: JsonSchema, limits: Limits = { timeoutMs: 10_000 }): Extra {
  return { version: "1.0.0", tool, title, output, needs: [], limits };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLang(value: unknown): value is Lang {
  return langs.some((lang) => lang === value);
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

export function fromLocalizedWebTools(make: (lang: Lang, messages: Messages) => AgentTool[]) {
  const tools = byLang((lang) => make(lang, allMessages[lang]));
  return (name: string, extra: Extra, adapt: (web: AgentTool) => AgentTool = (web) => web): ToolSpec => {
    const specs = byLang((lang) => {
      const web = tools[lang].find((tool) => tool.name === name);
      if (!web) throw new Error(`There is no web tool named ${name}.`);
      return fromWebTool(adapt(web), extra);
    });
    const { properties } = specs.es.input;
    return {
      ...specs.es,
      input: {
        ...specs.es.input,
        properties: {
          ...(isRecord(properties) ? properties : {}),
          lang: {
            enum: [...langs],
            default: "es",
            description: "Language for the names and texts in the result, as on the tool's page in that language: es, pt or en.",
          },
        },
      },
      run: (input, context) => {
        const { lang = "es", ...rest } = input;
        if (!isLang(lang)) throw new FrikitError("invalid_input", "Set lang to es, pt or en, or leave it out.");
        return specs[lang].run(rest, context);
      },
    };
  };
}
