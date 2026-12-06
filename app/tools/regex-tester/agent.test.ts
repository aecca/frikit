import { describe, expect, it, vi } from "vitest";
import { type Job, runRegex } from "./logic";
import { agentTools } from "./agent";

const runner = vi.hoisted(() => ({ slow: false }));

vi.mock("./runner", async (original) => {
  const actual = await original<typeof import("./runner")>();
  return {
    ...actual,
    createRunner: () => ({
      run: async (job: Job) => {
        if (runner.slow) throw new actual.RegexTimeout("The search took too long");
        return runRegex(job);
      },
      close: () => undefined,
    }),
  };
});

const [testRegex] = agentTools("es");

function run(input: Record<string, unknown>) {
  return testRegex.run(input, new AbortController().signal) as Promise<Record<string, unknown>>;
}

describe("test_regex", () => {
  it("is one read-only tool with a schema", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["test_regex"]);
    expect(testRegex.readOnly).toBe(true);
    expect(testRegex.input).toMatchObject({ type: "object", required: ["pattern", "text"] });
  });

  it("lists matches with numbered and named groups", async () => {
    expect(await run({ pattern: String.raw`(?<year>\d{4})-(\d{2})`, text: "2026-12 y 2027-01" })).toEqual({
      matchCount: 2,
      limited: false,
      matches: [
        { index: 0, text: "2026-12", groups: ["2026", "12"], namedGroups: { year: "2026" } },
        { index: 10, text: "2027-01", groups: ["2027", "01"], namedGroups: { year: "2027" } },
      ],
    });
  });

  it("uses the flags and previews a replacement", async () => {
    expect(await run({ pattern: "a", flags: "i", text: "Ana", replacement: "o" })).toEqual({
      matchCount: 1,
      limited: false,
      matches: [{ index: 0, text: "A", groups: [] }],
      replaced: "ona",
    });
    expect(await run({ pattern: "x", text: "abc" })).toMatchObject({ matchCount: 0, matches: [] });
  });

  it("lists at most 100 matches", async () => {
    const result = await run({ pattern: "a", text: "a".repeat(250) });
    expect(result.matchCount).toBe(250);
    expect(result.matches).toHaveLength(100);
  });

  it("explains bad input and slow patterns instead of failing", async () => {
    expect((await run({ text: "a" })).error).toContain("pattern");
    expect((await run({ pattern: "a" })).error).toContain("text");
    expect((await run({ pattern: "a", text: "a", flags: "gx" })).error).toContain("flags");
    expect((await run({ pattern: "a", text: "a", replacement: 1 })).error).toContain("replacement");
    expect((await run({ pattern: "(a", text: "a" })).error).toContain("Unterminated group");
    runner.slow = true;
    expect((await run({ pattern: "(a+)+$", text: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaab" })).error).toContain("(a+)+");
    runner.slow = false;
  });
});
