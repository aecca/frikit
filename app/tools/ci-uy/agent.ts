import { documentAgentTool } from "~/lib/documents";
import { checkCi } from "./logic";

export function agentTools() {
  return [
    documentAgentTool({
      name: "check_uruguay_id",
      description:
        "Checks whether Uruguayan cédula de identidad numbers (ID cards) are well formed, like this page: up to seven digits and the right check digit after them, written like 1.234.567-2 or without dots and hyphen. It can't tell whether a card exists or is current. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (with dots and a hyphen, like 1.234.567-2). An invalid one adds problem: characters (something other than digits, spaces, dots, hyphens and slashes), length (more than seven digits before the check digit, or none), format (a hyphen that isn't right before the last digit) or checkDigit (the last digit doesn't match, usually a typo).",
      numbers: "The cédula numbers to check, each as written, check digit included; spaces, dots and a hyphen before the check digit are fine.",
      noun: "cédula",
      example: "1.234.567-2",
      check: checkCi,
    }),
  ];
}
