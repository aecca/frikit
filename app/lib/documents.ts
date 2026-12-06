import type { AgentTool } from "./agent";

export type DocumentProblem = "characters" | "length" | "format" | "prefix" | "date" | "repeated" | "checkDigit";

export type InvalidDocument = { valid: false; problem: DocumentProblem };

export function compact(value: string) {
  return value.replace(/[\s.\-/]/g, "").toUpperCase();
}

const agentLimit = 5000;

export function documentAgentTool({
  name,
  description,
  numbers,
  noun,
  example,
  check,
}: {
  name: string;
  description: string;
  numbers: string;
  noun: string;
  example: string;
  check: (number: string) => { valid: boolean };
}): AgentTool {
  return {
    name,
    description,
    input: {
      type: "object",
      properties: {
        numbers: { type: "array", items: { type: "string" }, minItems: 1, maxItems: agentLimit, description: numbers },
      },
      required: ["numbers"],
    },
    readOnly: true,
    run: (input) => {
      const sent = input.numbers;
      if (!Array.isArray(sent) || !sent.every((number): number is string => typeof number === "string")) {
        return { error: `Send numbers as a list of strings, like ["${example}"].` };
      }
      const checked = sent.map((number) => number.trim()).filter(Boolean);
      if (checked.length === 0 || checked.length > agentLimit) {
        return { error: `Send from 1 to ${agentLimit} ${noun} numbers in numbers.` };
      }
      const results = checked.map((number) => ({ number, ...check(number) }));
      const validCount = results.filter((result) => result.valid).length;
      return { validCount, invalidCount: results.length - validCount, results };
    },
  };
}
