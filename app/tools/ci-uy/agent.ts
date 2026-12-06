import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { checkCi } from "./logic";

const limit = 5000;

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "check_uruguay_id",
      description:
        "Checks whether Uruguayan cédula de identidad numbers (ID cards) are well formed, like this page: up to seven digits and the right check digit after them, written like 1.234.567-2 or without dots and hyphen. It can't tell whether a card exists or is current. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (with dots and a hyphen, like 1.234.567-2). An invalid one adds problem: characters (something other than digits, spaces, dots, hyphens and slashes), length (more than seven digits before the check digit, or none), format (a hyphen that isn't right before the last digit) or checkDigit (the last digit doesn't match, usually a typo).",
      input: {
        type: "object",
        properties: {
          numbers: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: limit,
            description: "The cédula numbers to check, each as written, check digit included; spaces, dots and a hyphen before the check digit are fine.",
          },
        },
        required: ["numbers"],
      },
      readOnly: true,
      run: (input) => {
        const sent = input.numbers;
        if (!Array.isArray(sent) || !sent.every((number): number is string => typeof number === "string")) {
          return { error: 'Send numbers as a list of strings, like ["1.234.567-2"].' };
        }
        const numbers = sent.map((number) => number.trim()).filter(Boolean);
        if (numbers.length === 0 || numbers.length > limit) {
          return { error: `Send from 1 to ${limit} cédula numbers in numbers.` };
        }
        const results = numbers.map((number) => ({ number, ...checkCi(number) }));
        const validCount = results.filter((result) => result.valid).length;
        return { validCount, invalidCount: results.length - validCount, results };
      },
    },
  ];
}
