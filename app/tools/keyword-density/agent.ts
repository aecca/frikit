import type { AgentTool } from "~/lib/agent";
import { langs, type Lang } from "~/lib/paths";
import { densityOf, densityRange, keywordIn, listSize, prepare, type Term } from "./logic";

const ignoreOptions = [...langs, "none"] as const;

type Ignore = (typeof ignoreOptions)[number];

function isIgnore(value: unknown): value is Ignore {
  return ignoreOptions.some((option) => option === value);
}

function rounded(terms: Term[]) {
  return terms.map(({ term, count, percent }) => ({ term, count, percent: Math.round(percent * 100) / 100 }));
}

export function agentTools(lang: Lang): AgentTool[] {
  return [
    {
      name: "check_keyword_density",
      description: `Counts how often words and phrases repeat in a text, like this page. Returns words (total), unique, and the top ${listSize} words, two-word phrases and three-word phrases, each with count and percent of the total words. Phrases never cross punctuation or line breaks, and are listed only when they appear at least twice. Common words (articles, prepositions, pronouns) of one language can be left out of the lists; a phrase is left out when it starts or ends with one. With keyword, also returns how many times that exact phrase appears, its percent and a status: missing, low (under ${densityRange.low}%), good, or high (over ${densityRange.high}%, which can read as forced).`,
      input: {
        type: "object",
        properties: {
          text: { type: "string", description: "The text to analyze, like the body of a page or article." },
          ignore_common_words: {
            type: "string",
            enum: ignoreOptions,
            default: lang,
            description: "Leave out common words of es, pt or en from the lists, or none to keep them.",
          },
          keyword: { type: "string", description: "Optional word or phrase to count, like zapatillas para correr." },
        },
        required: ["text"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.text !== "string") return { error: "Send the text to analyze as a string in text." };
        const ignore = input.ignore_common_words ?? lang;
        if (!isIgnore(ignore)) return { error: "Set ignore_common_words to es, pt, en or none." };
        if (input.keyword !== undefined && typeof input.keyword !== "string") return { error: "Send keyword as a string, or leave it out." };
        const prepared = prepare(input.text, lang);
        const density = densityOf(prepared, ignore === "none" ? null : ignore);
        const keyword = input.keyword ? keywordIn(prepared, input.keyword, lang) : null;
        return {
          words: density.words,
          unique: density.unique,
          topWords: rounded(density.single),
          topPairs: rounded(density.pairs),
          topTriples: rounded(density.triples),
          ...(keyword && { keyword: { ...keyword, percent: Math.round(keyword.percent * 100) / 100 } }),
        };
      },
    },
  ];
}
