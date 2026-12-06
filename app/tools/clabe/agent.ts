import { documentAgentTool } from "~/lib/documents";
import { checkClabe } from "./logic";

export function agentTools() {
  return [
    documentAgentTool({
      name: "check_mexico_clabe",
      description:
        "Checks whether Mexican CLABE numbers (the 18-digit bank account keys used for SPEI transfers) are well formed, like this page: 18 digits, a bank code from Banxico's catalog of SPEI institutions and the right check digit. It can't tell who owns an account or whether it is open. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (the 18 digits), bank (code and name) and plaza (the three-digit city code; city and state come too when the code is in the ABM plaza catalog, and some digital banks use one plaza for every account). An invalid one adds problem: characters (something other than digits, spaces, dots, hyphens and slashes), length (not 18 digits), prefix (the first three digits are not a bank in Banxico's catalog) or checkDigit (the last digit doesn't match, usually a typo).",
      numbers: "The CLABE numbers to check, each as written; spaces, dots, hyphens and slashes are ignored.",
      noun: "CLABE",
      example: "012180004040404062",
      check: checkClabe,
    }),
  ];
}
