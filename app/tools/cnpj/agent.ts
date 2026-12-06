import { documentAgentTool } from "~/lib/documents";
import { checkCnpj } from "./logic";

export function agentTools() {
  return [
    documentAgentTool({
      name: "check_brazil_cnpj",
      description:
        "Checks whether Brazilian CNPJ numbers (company tax IDs) are well formed, like this page, the new ones with letters included: 14 characters ending in two digits, and the right check digits. It can't tell whether a CNPJ is active: for that, the person has to look it up at Receita Federal. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (like 12.345.678/0001-95), order (the four characters after the slash) and headOffice (true when order is 0001, the head office; otherwise it is a branch). An invalid one adds problem: characters (something other than letters, digits, spaces, dots, hyphens and slashes), length (not 14 characters), format (the last two aren't digits), repeated (the first 12 are all the same digit) or checkDigit (the last two digits don't match, usually a typo).",
      numbers: "The CNPJ numbers to check, each as written, in capitals or lowercase; spaces, dots, hyphens and slashes are ignored.",
      noun: "CNPJ",
      example: "12.345.678/0001-95",
      check: checkCnpj,
    }),
  ];
}
