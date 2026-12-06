import type { AgentTool } from "~/lib/agent";
import { numberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { resultDigits, ruleOfThree, showNumber, working } from "./logic";

const sides = ["a", "b", "c"] as const;

const list = new Intl.ListFormat("en");

const zero = {
  direct: "a can't be 0 in a direct proportion, because x is divided by it.",
  inverse: "c can't be 0 in an inverse proportion, because x is divided by it.",
};

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function agentTools(lang: Lang): AgentTool[] {
  return [
    {
      name: "solve_rule_of_three",
      description:
        "Finds the missing value x in a rule of three, like this page: if a goes with b, what goes with c? In a direct proportion both grow together, like quantity and price: x = b × c ÷ a (3 kg cost 12, so 5 kg cost 20). In an inverse proportion one shrinks as the other grows, like workers and days: x = a × b ÷ c (3 workers take 12 days, so 5 workers take 7.2). Returns x as a number and working, the calculation written out with numbers in the page's language.",
      input: {
        type: "object",
        properties: {
          a: { type: "number", description: "The known value." },
          b: { type: "number", description: "The value that goes with a." },
          c: { type: "number", description: "The new value, whose match is x." },
          proportion: {
            type: "string",
            enum: ["direct", "inverse"],
            default: "direct",
            description: "direct when both grow together, inverse when one shrinks as the other grows.",
          },
        },
        required: ["a", "b", "c"],
      },
      readOnly: true,
      run: (input) => {
        const values = sides.map((side) => input[side]);
        if (!values.every(isNumber)) {
          const missing = sides.filter((side) => !isNumber(input[side]));
          return { error: `Send ${list.format(missing)} as numbers, like 3 or 12.5.` };
        }
        const proportion = input.proportion ?? "direct";
        if (proportion !== "direct" && proportion !== "inverse") return { error: "Set proportion to direct or inverse." };
        const [a, b, c] = values;
        const x = ruleOfThree(proportion, a, b, c);
        if (x === null) return { error: zero[proportion] };
        const locale = numberLocale(lang);
        const steps = working(proportion, a, b, c, (value) => showNumber(value, locale, 10));
        return { x: Number(x.toPrecision(12)), working: `${steps} = ${showNumber(x, locale, resultDigits(x))}` };
      },
    },
  ];
}
