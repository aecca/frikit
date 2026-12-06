import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { checkNit } from "./logic";

const limit = 5000;

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "check_colombia_nit",
      description:
        "Checks Colombian NIT numbers (tax IDs) and works out their check digit, like this page. Send a NIT with its check digit after a hyphen, like 900123456-8, to check it; send it without the hyphen and digit to have the check digit calculated. It can't tell whether a NIT is registered: for that, the person has to look up its RUT status at DIAN. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (like 900.123.456-8) and calculated (true when the check digit wasn't sent and was worked out). An invalid one adds problem: characters (something other than digits, spaces, dots and one hyphen), format (more than one hyphen, or more than one digit after it), length (no digits, or more than 13 before the check digit) or checkDigit (the digit after the hyphen doesn't match, usually a typo).",
      input: {
        type: "object",
        properties: {
          numbers: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: limit,
            description: "The NIT numbers to check, each as written, with its check digit after a hyphen or without it; spaces and dots are ignored.",
          },
        },
        required: ["numbers"],
      },
      readOnly: true,
      run: (input) => {
        const sent = input.numbers;
        if (!Array.isArray(sent) || !sent.every((number): number is string => typeof number === "string")) {
          return { error: 'Send numbers as a list of strings, like ["900123456-8"].' };
        }
        const numbers = sent.map((number) => number.trim()).filter(Boolean);
        if (numbers.length === 0 || numbers.length > limit) {
          return { error: `Send from 1 to ${limit} NIT numbers in numbers.` };
        }
        const results = numbers.map((number) => ({ number, ...checkNit(number) }));
        const validCount = results.filter((result) => result.valid).length;
        return { validCount, invalidCount: results.length - validCount, results };
      },
    },
  ];
}
