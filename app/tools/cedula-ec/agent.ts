import { documentAgentTool } from "~/lib/documents";
import { checkEcuadorId } from "./logic";

export function agentTools() {
  return [
    documentAgentTool({
      name: "check_ecuador_id",
      description:
        "Checks whether Ecuadorian cédula numbers (10-digit ID cards) and RUC numbers (13-digit tax IDs) are well formed, like this page: a province code from 01 to 24 or 30, a valid third digit, the right ending for a RUC and, for cédulas and individuals' RUCs, the right check digit. The SRI doesn't give RUCs of companies and public institutions a check digit, so for those only the structure is checked; to confirm one, or to see whether any RUC is active, the person has to look it up at the SRI. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (the digits without separators), kind and, except for code 30 and the final consumer, province (where it was registered). kind is cedula (an ID card; third digit 0 to 6, 6 for some foreign residents), person (an individual's RUC: the cédula plus 001), company (third digit 9: a company or a foreigner without a cédula), public (third digit 6 and ending in 0001: a public institution) or finalConsumer (9999999999999, the generic RUC for final consumers). An invalid one adds problem: characters (something other than digits, spaces, dots, hyphens and slashes), length (not 10 or 13 digits), prefix (an unknown province code or third digit), format (a RUC that doesn't end in 001) or checkDigit (the tenth digit doesn't match, usually a typo).",
      numbers: "The cédula or RUC numbers to check, each as written; spaces, dots, hyphens and slashes are ignored.",
      noun: "cédula or RUC",
      example: "1714307103",
      check: checkEcuadorId,
    }),
  ];
}
