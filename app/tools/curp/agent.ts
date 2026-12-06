import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { checkCurp, regions } from "./logic";

const limit = 5000;

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "check_mexico_curp",
      description:
        "Checks whether Mexican CURP numbers (personal IDs) are well formed, like this page: 18 characters, a real birth date that isn't in the future, a known state and the right check digit. It can't tell whether a CURP is registered: for that, the person has to look it up at RENAPO. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds curp (in capitals, without separators), sex (H man, M woman, X non-binary), birth (the birth date, YYYY-MM-DD), state (the two-letter code of the birth state, NE for born outside Mexico) and stateName (the state's name, left out for NE). An invalid one adds problem: characters (something other than letters, digits, spaces, dots and hyphens), length (not 18 characters), format (letters and digits not where a CURP has them, or an unknown sex or state), date (the birth date doesn't exist or is in the future) or checkDigit (the last digit doesn't match, usually a typo).",
      input: {
        type: "object",
        properties: {
          numbers: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: limit,
            description: "The CURP numbers to check, each as written, in capitals or lowercase; spaces, dots and hyphens are ignored.",
          },
        },
        required: ["numbers"],
      },
      readOnly: true,
      run: (input) => {
        const sent = input.numbers;
        if (!Array.isArray(sent) || !sent.every((number): number is string => typeof number === "string")) {
          return { error: 'Send numbers as a list of strings, like ["HEGG560427MVZRRL04"].' };
        }
        const numbers = sent.map((number) => number.trim()).filter(Boolean);
        if (numbers.length === 0 || numbers.length > limit) {
          return { error: `Send from 1 to ${limit} CURP numbers in numbers.` };
        }
        const results = numbers.map((number) => {
          const result = checkCurp(number);
          if (!result.valid || result.state === "NE") return { number, ...result };
          return { number, ...result, stateName: regions[result.state] };
        });
        const validCount = results.filter((result) => result.valid).length;
        return { validCount, invalidCount: results.length - validCount, results };
      },
    },
  ];
}
