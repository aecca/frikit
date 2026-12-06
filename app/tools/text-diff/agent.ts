import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { compareTexts, defaultLimits, type DiffMode, type DiffPart } from "./logic";

const context = 80;

function shorten(part: DiffPart) {
  const characters = Array.from(part.text);
  if (part.type !== "equal" || characters.length <= context * 2 + 40) return part;
  return {
    type: part.type,
    text: `${characters.slice(0, context).join("")}…${characters.slice(-context).join("")}`,
    omitted: characters.length - context * 2,
  };
}

function isMode(value: unknown): value is DiffMode {
  return value === "words" || value === "lines";
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "compare_texts",
      description: `Compares two versions of a text and finds what was added, removed or changed, like this page. Compares word by word by default, or line by line. Returns same (true when they match), comparedBy, changes (how many places differ), added and removed (how many words or lines), and parts: the text in order as {type: "equal" | "removed" | "added", text}, where a change is a removed part followed by an added one. Unchanged stretches longer than ${context * 2 + 40} characters keep only their first and last ${context} characters around «…», and omitted says how many characters were left out. When the two texts add up to more than about ${(defaultLimits.maxWordTokens / 2).toLocaleString("en-US")} words, or have too many changes to compare word by word, they are compared line by line even when words are asked for, and comparedBy says so.`,
      input: {
        type: "object",
        properties: {
          before: { type: "string", description: "The original text." },
          after: { type: "string", description: "The new text." },
          by: { type: "string", enum: ["words", "lines"], default: "words", description: "Compare word by word or line by line." },
        },
        required: ["before", "after"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.before !== "string" || typeof input.after !== "string") {
          return { error: "Send both versions as strings: the original in before and the new one in after." };
        }
        const by = input.by ?? "words";
        if (!isMode(by)) return { error: "Set by to words or lines." };
        const result = compareTexts(input.before, input.after, by);
        return {
          same: result.changes === 0,
          comparedBy: result.mode,
          changes: result.changes,
          added: result.added,
          removed: result.removed,
          parts: result.parts.map(shorten),
        };
      },
    },
  ];
}
