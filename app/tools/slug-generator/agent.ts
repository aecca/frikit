import type { AgentTool } from "~/lib/agent";
import { langs, type Lang } from "~/lib/paths";
import { isLength, lengthRange, numberRepeats, repeatedSlugs, slugify } from "./logic";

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

export function agentTools(lang: Lang): AgentTool[] {
  return [
    {
      name: "make_slugs",
      description: `Turns titles into URL slugs, like this page: lowercase, accents removed (ñ becomes n, ç becomes c), Cyrillic and Greek letters spelled in Latin letters (Москва becomes moskva, Αθήνα becomes athina), dotted abbreviations joined (S.A.C. becomes sac), & written as the language's "and" (y, e or and) when it stands between spaces, and every run of other characters replaced by one hyphen. Optionally removes short words (articles, prepositions and conjunctions) of the language, and cuts each slug at the last whole word within max_length characters (${lengthRange.min} to ${lengthRange.max}). A title with no letters or numbers gives an empty slug. Returns { slugs } in the same order as titles, plus repeated: the slugs that more than one title gives, since two pages can't share a URL; with number_repeats, the second and later copies get -2, -3… instead.`,
      input: {
        type: "object",
        properties: {
          titles: { type: "array", items: { type: "string" }, description: "The titles to turn into slugs." },
          language: { type: "string", enum: langs, default: lang, description: "Language of the titles: es, pt or en." },
          remove_short_words: {
            type: "boolean",
            default: false,
            description: "Remove short words of the language: es (de, la, y…), pt (de, o, e…) or en (the, of, and…).",
          },
          max_length: {
            type: "integer",
            minimum: lengthRange.min,
            maximum: lengthRange.max,
            description: "Longest slug, in characters. Leave out for no limit.",
          },
          number_repeats: { type: "boolean", default: false, description: "Add -2, -3… to slugs that repeat an earlier one." },
        },
        required: ["titles"],
      },
      readOnly: true,
      run: (input) => {
        if (!isTextList(input.titles)) return { error: "Send titles as a list of strings." };
        const language = input.language ?? lang;
        if (!isLang(language)) return { error: "Set language to es, pt or en." };
        const removeShort = input.remove_short_words ?? false;
        if (typeof removeShort !== "boolean") return { error: "Set remove_short_words to true or false." };
        const numbered = input.number_repeats ?? false;
        if (typeof numbered !== "boolean") return { error: "Set number_repeats to true or false." };
        const maxLength = lengthOf(input.max_length);
        if (maxLength === undefined) {
          return { error: `Set max_length to a whole number from ${lengthRange.min} to ${lengthRange.max}, or leave it out.` };
        }
        const slugs = input.titles.map((title) => slugify(title, { lang: language, removeShort, maxLength }));
        const repeated = [...repeatedSlugs(slugs)];
        if (numbered) return { slugs: numberRepeats(slugs, maxLength) };
        return repeated.length > 0 ? { slugs, repeated } : { slugs };
      },
    },
  ];
}
