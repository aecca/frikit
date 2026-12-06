import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { countText, wordsPerMinute } from "./logic";

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "count_words",
      description: `Counts the words, characters, sentences, paragraphs and lines of a text, like the word counter on this page. Returns numbers: words, characters, charactersWithoutSpaces, sentences, paragraphs, lines and readingSeconds (reading time at ${wordsPerMinute} words per minute). Characters are counted as a reader sees them, so an accented letter or an emoji is one character; numbers like 3.500 and hyphenated words count as one word. Works with any language and any length of text.`,
      input: {
        type: "object",
        properties: { text: { type: "string", description: "The text to count, exactly as written." } },
        required: ["text"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.text !== "string") return { error: "Send the text to count as a string in text." };
        return countText(input.text);
      },
    },
  ];
}
