import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { checkRut } from "./logic";

const limit = 5000;

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "check_chile_rut",
      description:
        "Checks whether Chilean RUT or RUN numbers (tax and national IDs) are well formed, like this page: up to 9 digits and the right check digit, 0 to 9 or K, at the end. It can't tell whether a number is registered: for that, the person has to look up its tax status at the SII. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (like 12.345.678-5). An invalid one adds problem: characters (something other than digits, K, spaces, dots and a hyphen), format (a K or a hyphen out of place), length (no digits, or more than 9 before the check digit) or checkDigit (the check digit doesn't match, usually a typo).",
      input: {
        type: "object",
        properties: {
          numbers: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: limit,
            description: "The RUT or RUN numbers to check, each as written, ending in its check digit; spaces, dots and the hyphen are optional.",
          },
        },
        required: ["numbers"],
      },
      readOnly: true,
      run: (input) => {
        const sent = input.numbers;
        if (!Array.isArray(sent) || !sent.every((number): number is string => typeof number === "string")) {
          return { error: 'Send numbers as a list of strings, like ["12.345.678-5"].' };
        }
        const numbers = sent.map((number) => number.trim()).filter(Boolean);
        if (numbers.length === 0 || numbers.length > limit) {
          return { error: `Send from 1 to ${limit} RUT or RUN numbers in numbers.` };
        }
        const results = numbers.map((number) => ({ number, ...checkRut(number) }));
        const validCount = results.filter((result) => result.valid).length;
        return { validCount, invalidCount: results.length - validCount, results };
      },
    },
  ];
}
