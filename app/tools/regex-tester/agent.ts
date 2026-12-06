import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { captureNames, compile, isFlags, timeLimit } from "./logic";
import { createRunner, RegexTimeout } from "./runner";

const listed = 100;

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "test_regex",
      description: `Runs a JavaScript regular expression on a text, in a separate thread that stops after ${timeLimit / 1000} seconds. Returns matchCount, the first ${listed} matches (index, text, groups with null for groups that took no part, and namedGroups), limited: true when there were more than 10,000 matches, and replaced when replacement is given (JavaScript's String.replace, so $1, $<name> and $& work).`,
      input: {
        type: "object",
        properties: {
          pattern: { type: "string", description: "The pattern without slashes, like (\\d{4})-(\\d{2})." },
          flags: { type: "string", default: "g", description: "JavaScript flags, any of d, g, i, m, s, u, v and y, like gi. Without g only the first match is found." },
          text: { type: "string", description: "The text to search." },
          replacement: { type: "string", description: "Replace the matches with this text and return the result in replaced." },
        },
        required: ["pattern", "text"],
      },
      readOnly: true,
      run: async (input, signal) => {
        if (typeof input.pattern !== "string") return { error: "Send pattern as a string, without the surrounding slashes." };
        if (typeof input.text !== "string") return { error: "Send the text to search in text, as a string." };
        const flags = input.flags ?? "g";
        if (typeof flags !== "string" || !isFlags(flags)) {
          return { error: "Set flags to letters from d, g, i, m, s, u, v and y, each once and never u with v, or leave it out." };
        }
        if (input.replacement !== undefined && typeof input.replacement !== "string") {
          return { error: "Send replacement as a string, or leave it out." };
        }
        const compiled = compile(input.pattern, flags);
        if ("problem" in compiled) return { error: `The pattern isn't valid JavaScript: ${compiled.message}.` };
        const runner = createRunner();
        try {
          const outcome = await runner.run(
            { pattern: input.pattern, flags, text: input.text, replacement: input.replacement ?? null },
            signal,
          );
          const names = captureNames(input.pattern);
          return {
            matchCount: outcome.matches.length,
            limited: outcome.limited,
            matches: outcome.matches.slice(0, listed).map((match) => {
              const named = names.flatMap((name, index) => (name === null ? [] : [[name, match.groups[index]] as const]));
              return { ...match, ...(named.length > 0 && { namedGroups: Object.fromEntries(named) }) };
            }),
            ...(outcome.replaced !== null && { replaced: outcome.replaced }),
          };
        } catch (error) {
          if (error instanceof RegexTimeout) {
            return {
              error: `The search took more than ${timeLimit / 1000} seconds and was stopped. The pattern likely backtracks too much, as nested repetition like (a+)+ does; simplify it.`,
            };
          }
          return { error: "The search was interrupted. Run it again." };
        } finally {
          runner.close();
        }
      },
    },
  ];
}
