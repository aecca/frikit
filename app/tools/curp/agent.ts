import { documentAgentTool } from "~/lib/documents";
import { checkCurp, regions } from "./logic";

function checkWithState(number: string) {
  const result = checkCurp(number);
  if (!result.valid || result.state === "NE") return result;
  return { ...result, stateName: regions[result.state] };
}

export function agentTools() {
  return [
    documentAgentTool({
      name: "check_mexico_curp",
      description:
        "Checks whether Mexican CURP numbers (personal IDs) are well formed, like this page: 18 characters, a real birth date that isn't in the future, a known state and the right check digit. It can't tell whether a CURP is registered: for that, the person has to look it up at RENAPO. Send up to 5000 at once. Returns validCount, invalidCount and results, in the order sent; each result has number (as sent) and valid. A valid one adds curp (in capitals, without separators), sex (H man, M woman, X non-binary), birth (the birth date, YYYY-MM-DD), state (the two-letter code of the birth state, NE for born outside Mexico) and stateName (the state's name, left out for NE). An invalid one adds problem: characters (something other than letters, digits, spaces, dots and hyphens), length (not 18 characters), format (letters and digits not where a CURP has them, or an unknown sex or state), date (the birth date doesn't exist or is in the future) or checkDigit (the last digit doesn't match, usually a typo).",
      numbers: "The CURP numbers to check, each as written, in capitals or lowercase; spaces, dots and hyphens are ignored.",
      noun: "CURP",
      example: "HEGG560427MVZRRL04",
      check: checkWithState,
    }),
  ];
}
