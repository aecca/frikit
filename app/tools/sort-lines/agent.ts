import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { type SortOptions, sortLines, type SortOrder, sortOrders } from "./logic";

type Toggle = Exclude<keyof SortOptions, "order">;

const toggles: { name: Toggle; description: string }[] = [
  { name: "removeDuplicates", description: "Remove repeated lines, keeping the first one." },
  { name: "removeEmpty", description: "Remove empty lines." },
  {
    name: "ignoreCase",
    description: "Treat uppercase and lowercase, and letters with and without accents, as the same when sorting and finding repeats.",
  },
];

function isOrder(value: unknown): value is SortOrder {
  return sortOrders.some((order) => order === value);
}

export function agentTools(lang: Lang): AgentTool[] {
  return [
    {
      name: "sort_lines",
      description:
        "Sorts a list with one item per line, like this page: from A to Z, from Z to A, in random order or keeping the order, and can remove repeated and empty lines. Sorting follows the alphabet of the page's language and reads numbers by value, so 2 comes before 10. Spaces around each line are trimmed. Returns the new list as text, lines (how many are left), duplicates and empty (how many were removed).",
      input: {
        type: "object",
        properties: {
          text: { type: "string", description: "The list, one item per line." },
          order: {
            type: "string",
            enum: sortOrders,
            default: "az",
            description: "az (A to Z), za (Z to A), random (shuffled with a secure random generator) or none (keep the order, only remove lines).",
          },
          ...Object.fromEntries(
            toggles.map(({ name, description }) => [name, { type: "boolean", default: true, description }]),
          ),
        },
        required: ["text"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.text !== "string") return { error: "Send the list as a string in text, one item per line." };
        const order = input.order ?? "az";
        if (!isOrder(order)) return { error: "Set order to az, za, random or none." };
        const options: SortOptions = { order, removeDuplicates: true, removeEmpty: true, ignoreCase: true };
        for (const { name } of toggles) {
          const value = input[name];
          if (value === undefined) continue;
          if (typeof value !== "boolean") return { error: `Set ${name} to true or false, or leave it out to use the default.` };
          options[name] = value;
        }
        return sortLines(input.text, options, lang);
      },
    },
  ];
}
