import { documentAgentTool } from "~/lib/documents";
import { checkRut } from "./logic";

export function agentTools() {
  return [
    documentAgentTool({
      name: "check_chile_rut",
      description:
        "Checks whether Chilean RUT or RUN numbers (tax and national IDs) are well formed, like this page: up to 9 digits and the right check digit, 0 to 9 or K, at the end. It can't tell whether a number is registered: for that, the person has to look up its tax status at the SII. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (like 12.345.678-5). An invalid one adds problem: characters (something other than digits, K, spaces, dots and a hyphen), format (a K or a hyphen out of place), length (no digits, or more than 9 before the check digit) or checkDigit (the check digit doesn't match, usually a typo).",
      numbers: "The RUT or RUN numbers to check, each as written, ending in its check digit; spaces, dots and the hyphen are optional.",
      noun: "RUT or RUN",
      example: "12.345.678-5",
      check: checkRut,
    }),
  ];
}
