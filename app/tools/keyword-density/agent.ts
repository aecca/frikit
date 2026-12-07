import type { AgentTool } from "~/lib/agent";
import { langs, type Lang } from "~/lib/paths";
import { densityOf, keywordIn, listSize, looksLikeHtml, prepare, type Term, visibleText } from "./logic";

function isLang(value: unknown): value is Lang {
  return langs.some((option) => option === value);
}

function rounded(terms: Term[]) {
  return terms.map(({ term, forms, count, percent }) => ({ term, ...(forms.length > 1 ? { forms } : {}), count, percent: Math.round(percent * 100) / 100 }));
}

export function agentTools(lang: Lang): AgentTool[] {
  return [
    {
      name: "check_keyword_density",
      description: `Counts how often words and phrases repeat in a text, like this page, to spot words repeated so much they read as forced and terms that are missing. Keyword density is not a Google ranking factor and there is no ideal percent. Pasted HTML is reduced to the text people see (no scripts, styles, head, comments or hidden elements). Singular and plural forms of the same word (zapatilla and zapatillas, canção and canções, city and cities) are counted together, in words, phrases and the keyword. Returns words (total), unique, html (true when the input was HTML), and the top ${listSize} words, two-word phrases and three-word phrases, each with count, percent of the total words and, when forms were grouped, forms. Phrases never cross punctuation or line breaks, and are listed only when they appear at least twice. Common words (articles, prepositions, pronouns, forms of to be and to have) can be left out of the lists; a phrase is left out when it starts or ends with one. With keyword, also returns how many times it appears, its percent and a status: missing, present, or repeated (at least 3 times and over 5% of the text, which can read as forced).`,
      input: {
        type: "object",
        properties: {
          text: { type: "string", description: "The text or HTML to analyze, like the body of a page or article." },
          language: { type: "string", enum: langs, default: lang, description: "Language of the text, for common words and plurals." },
          ignore_common_words: { type: "boolean", default: true, description: "Leave common words out of the lists." },
          keyword: { type: "string", description: "Optional word or phrase to count, like zapatillas para correr." },
        },
        required: ["text"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.text !== "string") return { error: "Send the text to analyze as a string in text." };
        const language = input.language ?? lang;
        if (!isLang(language)) return { error: "Set language to es, pt or en." };
        const ignoreCommon = input.ignore_common_words ?? true;
        if (typeof ignoreCommon !== "boolean") return { error: "Set ignore_common_words to true or false." };
        if (input.keyword !== undefined && typeof input.keyword !== "string") return { error: "Send keyword as a string, or leave it out." };
        const html = looksLikeHtml(input.text);
        const prepared = prepare(html ? visibleText(input.text) : input.text, language);
        const density = densityOf(prepared, language, ignoreCommon);
        const keyword = input.keyword ? keywordIn(prepared, input.keyword, language, language) : null;
        return {
          words: density.words,
          unique: density.unique,
          html,
          topWords: rounded(density.single),
          topPairs: rounded(density.pairs),
          topTriples: rounded(density.triples),
          ...(keyword && { keyword: { ...keyword, percent: Math.round(keyword.percent * 100) / 100 } }),
        };
      },
    },
  ];
}
