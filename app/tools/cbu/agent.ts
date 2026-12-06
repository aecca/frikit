import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { checkCbu } from "./logic";

const limit = 5000;

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "check_argentina_cbu",
      description:
        "Checks whether Argentine CBU and CVU numbers (22-digit keys for bank and digital wallet accounts) are well formed, like this page: 22 digits, a known entity code and both check digits. It can't tell who owns an account or whether it is open, and it can't read an alias. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (the 22 digits) and kind: cbu (a bank account; bank has the entity code and name from the BCRA's current list, and branch the four-digit branch number) or cvu (it starts with 000: an account at a digital wallet or other payment provider; provider is its four-digit code). An invalid one adds problem: characters (something other than digits, spaces, dots, hyphens and slashes), length (not 22 digits), repeated (all zeros), prefix (the first three digits are not an entity in the BCRA's list, nor 000) or checkDigit (the 8th or the 22nd digit doesn't match, usually a typo).",
      input: {
        type: "object",
        properties: {
          numbers: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: limit,
            description: "The CBU or CVU numbers to check, each as written; spaces, dots, hyphens and slashes are ignored.",
          },
        },
        required: ["numbers"],
      },
      readOnly: true,
      run: (input) => {
        const sent = input.numbers;
        if (!Array.isArray(sent) || !sent.every((number): number is string => typeof number === "string")) {
          return { error: 'Send numbers as a list of strings, like ["0110599520000038632921"].' };
        }
        const numbers = sent.map((number) => number.trim()).filter(Boolean);
        if (numbers.length === 0 || numbers.length > limit) {
          return { error: `Send from 1 to ${limit} CBU or CVU numbers in numbers.` };
        }
        const results = numbers.map((number) => ({ number, ...checkCbu(number) }));
        const validCount = results.filter((result) => result.valid).length;
        return { validCount, invalidCount: results.length - validCount, results };
      },
    },
  ];
}
