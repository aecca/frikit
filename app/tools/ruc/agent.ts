import { documentAgentTool } from "~/lib/documents";
import { checkRuc } from "./logic";

export function agentTools() {
  return [
    documentAgentTool({
      name: "check_peru_ruc",
      description:
        "Checks whether Peruvian RUC numbers (tax IDs) are well formed, like this page: 11 digits, a known type prefix and the right check digit. It can't tell whether a RUC is active: for that, the person has to look it up at SUNAT. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds ruc (the 11 digits) and kind: company (starts with 20), person (starts with 10; dni is the person's DNI) or other (starts with 15, 16 or 17: a person with another kind of ID). An invalid one adds problem: characters (something other than digits, spaces, dots and hyphens), length (not 11 digits), prefix (doesn't start with 10, 15, 16, 17 or 20) or checkDigit (the last digit doesn't match, usually a typo).",
      numbers: "The RUC numbers to check, each as written; spaces, dots and hyphens are ignored.",
      noun: "RUC",
      example: "20131312955",
      check: checkRuc,
    }),
  ];
}
