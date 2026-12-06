import { documentAgentTool } from "~/lib/documents";
import { checkCuit } from "./logic";

export function agentTools() {
  return [
    documentAgentTool({
      name: "check_argentina_cuit",
      description:
        "Checks whether Argentine CUIT or CUIL numbers (tax and labor IDs) are well formed, like this page: 11 digits, a known type prefix and the right check digit. It can't tell whether a number is registered: for that, the person has to look up its record at ARCA. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (like 20-12345678-6) and kind: person (starts with 20, 23, 24, 25, 26 or 27) or entity (a company or organization: starts with 30, 33 or 34). An invalid one adds problem: characters (something other than digits, spaces, dots, hyphens and slashes), length (not 11 digits), prefix (doesn't start with one of those) or checkDigit (the last digit doesn't match, usually a typo).",
      numbers: "The CUIT or CUIL numbers to check, each as written; spaces, dots, hyphens and slashes are ignored.",
      noun: "CUIT or CUIL",
      example: "20-12345678-6",
      check: checkCuit,
    }),
  ];
}
