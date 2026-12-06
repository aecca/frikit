import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { checkCnpj } from "./logic";

const limit = 5000;

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "check_brazil_cnpj",
      description:
        "Checks whether Brazilian CNPJ numbers (company tax IDs) are well formed, like this page, the new ones with letters included: 14 characters ending in two digits, and the right check digits. It can't tell whether a CNPJ is active: for that, the person has to look it up at Receita Federal. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (like 12.345.678/0001-95), order (the four characters after the slash) and headOffice (true when order is 0001, the head office; otherwise it is a branch). An invalid one adds problem: characters (something other than letters, digits, spaces, dots, hyphens and slashes), length (not 14 characters), format (the last two aren't digits), repeated (the first 12 are all the same digit) or checkDigit (the last two digits don't match, usually a typo).",
      input: {
        type: "object",
        properties: {
          numbers: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: limit,
            description: "The CNPJ numbers to check, each as written, in capitals or lowercase; spaces, dots, hyphens and slashes are ignored.",
          },
        },
        required: ["numbers"],
      },
      readOnly: true,
      run: (input) => {
        const sent = input.numbers;
        if (!Array.isArray(sent) || !sent.every((number): number is string => typeof number === "string")) {
          return { error: 'Send numbers as a list of strings, like ["12.345.678/0001-95"].' };
        }
        const numbers = sent.map((number) => number.trim()).filter(Boolean);
        if (numbers.length === 0 || numbers.length > limit) {
          return { error: `Send from 1 to ${limit} CNPJ numbers in numbers.` };
        }
        const results = numbers.map((number) => ({ number, ...checkCnpj(number) }));
        const validCount = results.filter((result) => result.valid).length;
        return { validCount, invalidCount: results.length - validCount, results };
      },
    },
  ];
}
