import { documentAgentTool } from "~/lib/documents";
import { checkCbu } from "./logic";

export function agentTools() {
  return [
    documentAgentTool({
      name: "check_argentina_cbu",
      description:
        "Checks whether Argentine CBU and CVU numbers (22-digit keys for bank and digital wallet accounts) are well formed, like this page: 22 digits, a known entity code and both check digits. It can't tell who owns an account or whether it is open, and it can't read an alias. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (the 22 digits) and kind: cbu (a bank account; bank has the entity code and name from the BCRA's current list, and branch the four-digit branch number) or cvu (it starts with 000: an account at a digital wallet or other payment provider; provider is its four-digit code). An invalid one adds problem: characters (something other than digits, spaces, dots, hyphens and slashes), length (not 22 digits), repeated (all zeros), prefix (the first three digits are not an entity in the BCRA's list, nor 000) or checkDigit (the 8th or the 22nd digit doesn't match, usually a typo).",
      numbers: "The CBU or CVU numbers to check, each as written; spaces, dots, hyphens and slashes are ignored.",
      noun: "CBU or CVU",
      example: "0110599520000038632921",
      check: checkCbu,
    }),
  ];
}
