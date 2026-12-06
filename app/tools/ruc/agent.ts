import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { checkRuc } from "./logic";

const limit = 5000;

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "check_peru_ruc",
      description:
        "Checks whether Peruvian RUC numbers (tax IDs) are well formed, like this page: 11 digits, a known type prefix and the right check digit. It can't tell whether a RUC is active: for that, the person has to look it up at SUNAT. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds ruc (the 11 digits) and kind: company (starts with 20), person (starts with 10; dni is the person's DNI) or other (starts with 15, 16 or 17: a person with another kind of ID). An invalid one adds problem: characters (something other than digits, spaces, dots and hyphens), length (not 11 digits), prefix (doesn't start with 10, 15, 16, 17 or 20) or checkDigit (the last digit doesn't match, usually a typo).",
      input: {
        type: "object",
        properties: {
          numbers: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: limit,
            description: "The RUC numbers to check, each as written; spaces, dots and hyphens are ignored.",
          },
        },
        required: ["numbers"],
      },
      readOnly: true,
      run: (input) => {
        const sent = input.numbers;
        if (!Array.isArray(sent) || !sent.every((number): number is string => typeof number === "string")) {
          return { error: 'Send numbers as a list of strings, like ["20131312955"].' };
        }
        const numbers = sent.map((number) => number.trim()).filter(Boolean);
        if (numbers.length === 0 || numbers.length > limit) {
          return { error: `Send from 1 to ${limit} RUC numbers in numbers.` };
        }
        const results = numbers.map((number) => ({ number, ...checkRuc(number) }));
        const validCount = results.filter((result) => result.valid).length;
        return { validCount, invalidCount: results.length - validCount, results };
      },
    },
  ];
}
