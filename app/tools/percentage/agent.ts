import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { percentChange, percentOf, whatPercent } from "./logic";

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function pair(input: Record<string, unknown>, first: string, second: string): [number, number] | { error: string } {
  const a = input[first];
  const b = input[second];
  if (isNumber(a) && isNumber(b)) return [a, b];
  const missing = [first, second].filter((name) => !isNumber(input[name]));
  return { error: `Send ${missing.join(" and ")} as ${missing.length === 1 ? "a number" : "numbers"}, like 15 or 12.5.` };
}

function tidy(value: number) {
  return Number(value.toPrecision(12));
}

function schema(first: [string, string], second: [string, string]) {
  return {
    type: "object",
    properties: {
      [first[0]]: { type: "number", description: first[1] },
      [second[0]]: { type: "number", description: second[1] },
    },
    required: [first[0], second[0]],
  };
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "calculate_percent_of",
      description:
        "Works out a percentage of a number, like the first question on this page: 15 % of 200 is 30. Use it for discounts, tips, taxes or commissions. Returns result as a number.",
      input: schema(["percent", "The percentage, like 15 for 15 %."], ["number", "The number to take it from."]),
      readOnly: true,
      run: (input) => {
        const values = pair(input, "percent", "number");
        if (!Array.isArray(values)) return values;
        return { result: tidy(percentOf(...values)) };
      },
    },
    {
      name: "calculate_what_percent",
      description:
        "Works out what percentage a part is of a total, like the second question on this page: 30 is 15 % of 200. Returns percent as a number. The total can't be 0.",
      input: schema(["part", "The part."], ["total", "The total the part belongs to."]),
      readOnly: true,
      run: (input) => {
        const values = pair(input, "part", "total");
        if (!Array.isArray(values)) return values;
        const percent = whatPercent(...values);
        return percent === null ? { error: "The total can't be 0: send the number the part is a share of." } : { percent: tidy(percent) };
      },
    },
    {
      name: "calculate_percent_change",
      description:
        "Works out by what percentage a value went up or down, like the third question on this page: from 200 to 250 is 25 %, from 80 to 60 is −25 %. Returns percent as a number, negative when the value went down. The change is measured against the size of the starting value, which can't be 0.",
      input: schema(["from", "The starting value."], ["to", "The final value."]),
      readOnly: true,
      run: (input) => {
        const values = pair(input, "from", "to");
        if (!Array.isArray(values)) return values;
        const percent = percentChange(...values);
        return percent === null
          ? { error: "A change from 0 has no percentage: send a starting value in from that isn't 0." }
          : { percent: tidy(percent) };
      },
    },
  ];
}
