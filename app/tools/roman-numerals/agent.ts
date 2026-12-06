import type { AgentTool } from "~/lib/agent";
import { numberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Problem, readRoman } from "./logic";

const problems: Record<Problem, string> = {
  range: "Roman numerals go from 1 to 3999 (MMMCMXCIX). Send a whole number or a numeral in that range.",
  decimals: "Roman numerals have no decimals. Send a whole number from 1 to 3999.",
  letters: "Send a whole number from 1 to 3999, or a Roman numeral that uses only I, V, X, L, C, D and M.",
  invalid: "That isn't a valid Roman numeral. Write the symbols from largest to smallest, like MCMXCIV, or send the number instead.",
};

export function agentTools(lang: Lang): AgentTool[] {
  return [
    {
      name: "convert_roman_numeral",
      description:
        "Converts between whole numbers and Roman numerals, like this page: send a number from 1 to 3999 to get its Roman numeral, or a Roman numeral, in capitals or lowercase, to get its number. Returns value (the number), roman (the numeral written the standard way) and parts (each place with its numeral and value, like CM and 900). A numeral that isn't written the standard way, like IIII, returns an error that gives the standard spelling.",
      input: {
        type: "object",
        properties: {
          value: {
            type: "string",
            description: "A whole number from 1 to 3999, like 1994, or a Roman numeral, like MCMXCIV.",
          },
        },
        required: ["value"],
      },
      readOnly: true,
      run: (input) => {
        const numeric = typeof input.value === "number";
        const text = numeric ? String(input.value) : input.value;
        if (typeof text !== "string") return { error: "Send value as text, like 1994 or MCMXCIV." };
        const reading = readRoman(text, numeric ? "en-US" : numberLocale(lang));
        switch (reading.kind) {
          case "empty":
            return { error: "value is empty. Send a whole number from 1 to 3999 or a Roman numeral." };
          case "fix":
            return { error: `${reading.written} isn't written the standard way: it is ${reading.roman}. Send ${reading.roman} instead.` };
          case "problem":
            return { error: problems[reading.problem] };
          default:
            return { value: reading.value, roman: reading.roman, parts: reading.parts };
        }
      },
    },
  ];
}
