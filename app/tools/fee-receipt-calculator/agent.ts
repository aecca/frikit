import type { AgentTool } from "~/lib/agent";
import { inputReader } from "~/lib/agent-input";
import type { Lang } from "~/lib/paths";
import { calculateFee, type Direction, retentionFrom, retentionRate, suspensionLimit } from "./logic";

const directions: readonly Direction[] = ["gross", "net"];

export function agentTools(_lang: Lang): AgentTool[] {
  const amounts = new Intl.NumberFormat("en");
  return [
    {
      name: "calculate_peru_fee_receipt",
      description: `Works out the income tax withheld from a recibo por honorarios in Peru, like this page: the company paying withholds ${amounts.format(retentionRate * 100)} % when the receipt is over S/ ${amounts.format(retentionFrom)}, unless the worker has a withholding suspension from SUNAT, which can be asked for when the year's income won't go over S/ ${amounts.format(suspensionLimit.yearly)} (the ${suspensionLimit.year} limit). From the receipt amount it gives what the worker gets; from what the worker wants to get, the amount to issue the receipt for. Amounts are in soles (S/), rounded to cents. Returns gross (the receipt amount), withholding and net (what the worker gets).`,
      input: {
        type: "object",
        properties: {
          amount: { type: "number", minimum: 0, description: "The amount in soles, like 2500: the receipt amount, or what the worker wants to get when from is net." },
          from: {
            type: "string",
            enum: directions,
            default: "gross",
            description: "gross when amount is the receipt amount, net when it is what the worker wants to get.",
          },
          suspended: { type: "boolean", default: false, description: "true if the worker has a withholding suspension, so nothing is withheld." },
        },
        required: ["amount"],
      },
      readOnly: true,
      run: (input) => {
        const read = inputReader(input);
        const amount = read.amount("amount", 2500);
        const direction = read.choice("from", directions, "gross");
        const suspended = read.flag("suspended");
        const problem = read.problem();
        if (problem) return problem;
        const fee = calculateFee(amount, direction, suspended);
        return { gross: fee.gross, withholding: fee.retention, net: fee.net };
      },
    },
  ];
}
