import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { checkCuit } from "./logic";

const limit = 5000;

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "check_argentina_cuit",
      description:
        "Checks whether Argentine CUIT or CUIL numbers (tax and labor IDs) are well formed, like this page: 11 digits, a known type prefix and the right check digit. It can't tell whether a number is registered: for that, the person has to look up its record at ARCA. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (like 20-12345678-6) and kind: person (starts with 20, 23, 24, 25, 26 or 27) or entity (a company or organization: starts with 30, 33 or 34). An invalid one adds problem: characters (something other than digits, spaces, dots, hyphens and slashes), length (not 11 digits), prefix (doesn't start with one of those) or checkDigit (the last digit doesn't match, usually a typo).",
      input: {
        type: "object",
        properties: {
          numbers: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: limit,
            description: "The CUIT or CUIL numbers to check, each as written; spaces, dots, hyphens and slashes are ignored.",
          },
        },
        required: ["numbers"],
      },
      readOnly: true,
      run: (input) => {
        const sent = input.numbers;
        if (!Array.isArray(sent) || !sent.every((number): number is string => typeof number === "string")) {
          return { error: 'Send numbers as a list of strings, like ["20-12345678-6"].' };
        }
        const numbers = sent.map((number) => number.trim()).filter(Boolean);
        if (numbers.length === 0 || numbers.length > limit) {
          return { error: `Send from 1 to ${limit} CUIT or CUIL numbers in numbers.` };
        }
        const results = numbers.map((number) => ({ number, ...checkCuit(number) }));
        const validCount = results.filter((result) => result.valid).length;
        return { validCount, invalidCount: results.length - validCount, results };
      },
    },
  ];
}
