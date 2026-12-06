import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { checkCpf } from "./logic";

const limit = 5000;

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "check_brazil_cpf",
      description:
        "Checks whether Brazilian CPF numbers (individual tax IDs) are well formed, like this page: 11 digits, not all the same, and the right two check digits. It can't tell whether a CPF is in good standing: for that, the person has to look it up at Receita Federal. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (like 123.456.789-09) and states (the states where it was issued, read from its ninth digit, like [\"SP\"]). An invalid one adds problem: characters (something other than digits, spaces, dots, hyphens and slashes), length (not 11 digits), repeated (all its digits are the same) or checkDigit (the last two digits don't match, usually a typo).",
      input: {
        type: "object",
        properties: {
          numbers: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: limit,
            description: "The CPF numbers to check, each as written; spaces, dots, hyphens and slashes are ignored.",
          },
        },
        required: ["numbers"],
      },
      readOnly: true,
      run: (input) => {
        const sent = input.numbers;
        if (!Array.isArray(sent) || !sent.every((number): number is string => typeof number === "string")) {
          return { error: 'Send numbers as a list of strings, like ["123.456.789-09"].' };
        }
        const numbers = sent.map((number) => number.trim()).filter(Boolean);
        if (numbers.length === 0 || numbers.length > limit) {
          return { error: `Send from 1 to ${limit} CPF numbers in numbers.` };
        }
        const results = numbers.map((number) => ({ number, ...checkCpf(number) }));
        const validCount = results.filter((result) => result.valid).length;
        return { validCount, invalidCount: results.length - validCount, results };
      },
    },
  ];
}
