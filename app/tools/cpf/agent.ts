import { documentAgentTool } from "~/lib/documents";
import { checkCpf } from "./logic";

export function agentTools() {
  return [
    documentAgentTool({
      name: "check_brazil_cpf",
      description:
        "Checks whether Brazilian CPF numbers (individual tax IDs) are well formed, like this page: 11 digits, not all the same, and the right two check digits. It can't tell whether a CPF is in good standing: for that, the person has to look it up at Receita Federal. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds formatted (like 123.456.789-09) and states (the states where it was issued, read from its ninth digit, like [\"SP\"]). An invalid one adds problem: characters (something other than digits, spaces, dots, hyphens and slashes), length (not 11 digits), repeated (all its digits are the same) or checkDigit (the last two digits don't match, usually a typo).",
      numbers: "The CPF numbers to check, each as written; spaces, dots, hyphens and slashes are ignored.",
      noun: "CPF",
      example: "123.456.789-09",
      check: checkCpf,
    }),
  ];
}
