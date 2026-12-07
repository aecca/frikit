import type { AgentTool } from "~/lib/agent";
import { langs, type Lang } from "~/lib/paths";
import { isLength, lengthRange, slugify } from "./logic";

function isLang(value: unknown): value is Lang {
  return langs.some((lang) => lang === value);
}

function isTextList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function lengthOf(value: unknown) {
  if (value === undefined || value === null) return null;
  return typeof value === "number" && isLength(value) ? value : undefined;
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "make_slugs",
      description: `Turns titles into URL slugs, like this page: lowercase, accents removed (ñ becomes n, ç becomes c), every run of other characters replaced by one hyphen. Optionally removes short words (articles, prepositions and conjunctions) of one language, and cuts each slug at the last whole word within max_length characters (${lengthRange.min} to ${lengthRange.max}). A title with no letters or numbers gives an empty slug. Returns { slugs } in the same order as titles.`,
      input: {
        type: "object",
        properties: {
          titles: { type: "array", items: { type: "string" }, description: "The titles to turn into slugs." },
          remove_short_words: {
            type: "string",
            enum: langs,
            description: "Remove short words of this language: es (de, la, y…), pt (de, o, e…) or en (the, of, and…). Leave out to keep every word.",
          },
          max_length: {
            type: "integer",
            minimum: lengthRange.min,
            maximum: lengthRange.max,
            description: "Longest slug, in characters. Leave out for no limit.",
          },
        },
        required: ["titles"],
      },
      readOnly: true,
      run: (input) => {
        if (!isTextList(input.titles)) return { error: "Send titles as a list of strings." };
        const shortWords = input.remove_short_words ?? null;
        if (shortWords !== null && !isLang(shortWords)) return { error: "Set remove_short_words to es, pt or en, or leave it out." };
        const maxLength = lengthOf(input.max_length);
        if (maxLength === undefined) {
          return { error: `Set max_length to a whole number from ${lengthRange.min} to ${lengthRange.max}, or leave it out.` };
        }
        return { slugs: input.titles.map((title) => slugify(title, { shortWords, maxLength })) };
      },
    },
  ];
}
