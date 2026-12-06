import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { checkClabe } from "./logic";

const limit = 5000;

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "check_mexico_clabe",
      description:
        "Checks whether Mexican CLABE numbers (the 18-digit bank account keys used for SPEI transfers) are well formed, like this page: 18 digits, a bank code from Banxico's catalog of SPEI institutions and the right check digit. It can't tell who owns an account or whether it is open. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (the 18 digits), bank (code and name) and plaza (the three-digit city code; city and state come too when the code is in the ABM plaza catalog, and some digital banks use one plaza for every account). An invalid one adds problem: characters (something other than digits, spaces, dots, hyphens and slashes), length (not 18 digits), prefix (the first three digits are not a bank in Banxico's catalog) or checkDigit (the last digit doesn't match, usually a typo).",
      input: {
        type: "object",
        properties: {
          numbers: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: limit,
            description: "The CLABE numbers to check, each as written; spaces, dots, hyphens and slashes are ignored.",
          },
        },
        required: ["numbers"],
      },
      readOnly: true,
      run: (input) => {
        const sent = input.numbers;
        if (!Array.isArray(sent) || !sent.every((number): number is string => typeof number === "string")) {
          return { error: 'Send numbers as a list of strings, like ["012180004040404062"].' };
        }
        const numbers = sent.map((number) => number.trim()).filter(Boolean);
        if (numbers.length === 0 || numbers.length > limit) {
          return { error: `Send from 1 to ${limit} CLABE numbers in numbers.` };
        }
        const results = numbers.map((number) => ({ number, ...checkClabe(number) }));
        const validCount = results.filter((result) => result.valid).length;
        return { validCount, invalidCount: results.length - validCount, results };
      },
    },
  ];
}
