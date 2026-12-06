import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { type CaseMode, caseModes, convertCase } from "./logic";

function isMode(value: unknown): value is CaseMode {
  return caseModes.some((mode) => mode === value);
}

export function agentTools(lang: Lang): AgentTool[] {
  return [
    {
      name: "convert_case",
      description:
        "Changes the capitalization of a text, like the buttons on this page: upper (ALL CAPS), lower (all lowercase), sentence (Only the first letter of each sentence, the rest lowercase) or words (Each Word Capitalized). Handles accented letters and opening ¿ and ¡, and keeps line breaks and punctuation as they are. Proper names become lowercase in lower and sentence, so check them afterwards. Returns the converted text.",
      input: {
        type: "object",
        properties: {
          text: { type: "string", description: "The text to convert." },
          case: {
            type: "string",
            enum: caseModes,
            description: "upper, lower, sentence (first letter of each sentence) or words (first letter of each word).",
          },
        },
        required: ["text", "case"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.text !== "string") return { error: "Send the text to convert as a string in text." };
        if (!isMode(input.case)) return { error: "Set case to upper, lower, sentence or words." };
        return { text: convertCase(input.text, input.case, lang) };
      },
    },
  ];
}
