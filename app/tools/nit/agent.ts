import { documentAgentTool } from "~/lib/documents";
import { checkNit } from "./logic";

export function agentTools() {
  return [
    documentAgentTool({
      name: "check_colombia_nit",
      description:
        "Checks Colombian NIT numbers (tax IDs) and works out their check digit, like this page. Send a NIT with its check digit after a hyphen, like 900123456-8, to check it; send it without the hyphen and digit to have the check digit calculated. It can't tell whether a NIT is registered: for that, the person has to look up its RUT status at DIAN. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (like 900.123.456-8) and calculated (true when the check digit wasn't sent and was worked out). An invalid one adds problem: characters (something other than digits, spaces, dots and one hyphen), format (more than one hyphen, or more than one digit after it), length (no digits, or more than 13 before the check digit) or checkDigit (the digit after the hyphen doesn't match, usually a typo).",
      numbers: "The NIT numbers to check, each as written, with its check digit after a hyphen or without it; spaces and dots are ignored.",
      noun: "NIT",
      example: "900123456-8",
      check: checkNit,
    }),
  ];
}
