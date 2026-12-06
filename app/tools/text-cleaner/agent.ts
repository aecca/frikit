import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { type CleanOption, cleanOptions, cleanText, defaultCleanOptions } from "./logic";

const descriptions: Record<CleanOption, string> = {
  spaces: "Remove doubled, leading, trailing and invisible spaces.",
  emptyLines: "Leave at most one empty line between paragraphs and none at the start or end.",
  brokenLines: "Join lines that were cut in the middle of a sentence, as in text copied from a PDF, including words split with a hyphen. Lists and headings stay on their own lines.",
  lineBreaks: "Join everything into a single line.",
  accents: "Remove accents from letters (á becomes a), but keep ñ.",
  emojis: "Remove emojis.",
};

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "clean_text",
      description:
        "Tidies up text copied from a PDF, an email or a chat, like the Clean up button on this page. By default it removes extra spaces and extra empty lines and joins lines broken in the middle of a sentence; it can also put everything on one line, remove accents (keeping ñ) and remove emojis. Returns the cleaned text and changes: how many spaces, emptyLines, lineBreaks, accents and emojis were removed and how many brokenLines were joined.",
      input: {
        type: "object",
        properties: {
          text: { type: "string", description: "The text to clean." },
          ...Object.fromEntries(
            cleanOptions.map((option) => [
              option,
              { type: "boolean", default: defaultCleanOptions[option], description: descriptions[option] },
            ]),
          ),
        },
        required: ["text"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.text !== "string") return { error: "Send the text to clean as a string in text." };
        const options = { ...defaultCleanOptions };
        for (const option of cleanOptions) {
          const value = input[option];
          if (value === undefined) continue;
          if (typeof value !== "boolean") return { error: `Set ${option} to true or false, or leave it out to use the default.` };
          options[option] = value;
        }
        const { text, counts } = cleanText(input.text, options);
        return { text, changes: counts };
      },
    },
  ];
}
