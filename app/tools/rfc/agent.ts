import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { checkRfc } from "./logic";

const limit = 5000;

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "check_mexico_rfc",
      description:
        "Checks whether Mexican RFC numbers (tax IDs) are well formed, like this page: 13 characters for an individual or 12 for a company, a real date and the right check digit. It can't tell whether an RFC is registered, and a few registered RFCs don't match their check digit: for those, the person has to look it up at the SAT. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds rfc (in capitals, without separators) and kind: person (an individual; date is the birth date), company (date is the incorporation date), general (XAXX010101000, the generic RFC for the general public) or foreign (XEXX010101000, the generic RFC for foreign residents). Dates are YYYY-MM-DD. An invalid one adds problem: characters (something other than letters, digits, Ñ, &, spaces, dots and hyphens), length (not 12 or 13 characters), format (letters and digits not where an RFC has them), date (the date in it doesn't exist) or checkDigit (the last character doesn't match, usually a typo).",
      input: {
        type: "object",
        properties: {
          numbers: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: limit,
            description: "The RFC numbers to check, each as written, in capitals or lowercase; spaces, dots and hyphens are ignored.",
          },
        },
        required: ["numbers"],
      },
      readOnly: true,
      run: (input) => {
        const sent = input.numbers;
        if (!Array.isArray(sent) || !sent.every((number): number is string => typeof number === "string")) {
          return { error: 'Send numbers as a list of strings, like ["GODE561231GR8"].' };
        }
        const numbers = sent.map((number) => number.trim()).filter(Boolean);
        if (numbers.length === 0 || numbers.length > limit) {
          return { error: `Send from 1 to ${limit} RFC numbers in numbers.` };
        }
        const results = numbers.map((number) => ({ number, ...checkRfc(number) }));
        const validCount = results.filter((result) => result.valid).length;
        return { validCount, invalidCount: results.length - validCount, results };
      },
    },
  ];
}
