import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [sortLines] = agentTools("es");
const signal = new AbortController().signal;

describe("sort_lines", () => {
  it("is a read-only tool with the page's options and defaults", () => {
    expect(sortLines.name).toBe("sort_lines");
    expect(sortLines.readOnly).toBe(true);
    expect(sortLines.input).toMatchObject({
      required: ["text"],
      properties: {
        order: { enum: ["az", "za", "random", "none"], default: "az" },
        removeDuplicates: { type: "boolean", default: true },
        removeEmpty: { type: "boolean", default: true },
        ignoreCase: { type: "boolean", default: true },
      },
    });
  });

  it("sorts from A to Z, removing repeats and empty lines, like the page", () => {
    expect(sortLines.run({ text: "pera\n\nItem 10\nManzana\nItem 2\nPERA  \nñandú\nnube" }, signal)).toEqual({
      text: "Item 2\nItem 10\nManzana\nnube\nñandú\npera",
      lines: 6,
      duplicates: 1,
      empty: 1,
    });
  });

  it("uses every option", () => {
    expect(
      sortLines.run({ text: "b\nB\n\na", order: "za", removeDuplicates: false, removeEmpty: false, ignoreCase: false }, signal),
    ).toEqual({ text: "B\nb\na\n", lines: 4, duplicates: 0, empty: 0 });
    expect(sortLines.run({ text: "c\na\nb", order: "none" }, signal)).toMatchObject({ text: "c\na\nb" });
    const shuffled = sortLines.run({ text: "1\n2\n3\n4\n5", order: "random" }, signal) as { text: string };
    expect(shuffled.text.split("\n").sort()).toEqual(["1", "2", "3", "4", "5"]);
  });

  it("explains what to fix when the input is wrong", () => {
    expect(sortLines.run({ text: ["a", "b"] }, signal)).toEqual({ error: expect.stringContaining("text") });
    expect(sortLines.run({ text: "a", order: "asc" }, signal)).toEqual({ error: "Set order to az, za, random or none." });
    expect(sortLines.run({ text: "a", ignoreCase: 1 }, signal)).toEqual({
      error: "Set ignoreCase to true or false, or leave it out to use the default.",
    });
  });
});
