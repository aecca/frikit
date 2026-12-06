import { describe, expect, it } from "vitest";
import { captureNames, compile, highlight, isFlags, matchLimit, problemOf, readLiteral, runRegex, sortFlags } from "./logic";

function problem(pattern: string, flags = "g") {
  const result = compile(pattern, flags);
  return "problem" in result ? result.problem : null;
}

describe("compile", () => {
  it("compiles valid patterns", () => {
    const result = compile(String.raw`(\d+)-(?<month>\d+)`, "gi");
    expect("regex" in result && result.regex.flags).toBe("gi");
  });

  it("names what is wrong with a pattern", () => {
    expect(problem("(abc")).toBe("unterminatedGroup");
    expect(problem("abc)")).toBe("unmatchedParenthesis");
    expect(problem("[abc")).toBe("unterminatedClass");
    expect(problem("*abc")).toBe("nothingToRepeat");
    expect(problem("a{2", "u")).toBe("loneBrace");
    expect(problem("a{3,2}")).toBe("quantifierOrder");
    expect(problem("[z-a]")).toBe("classRangeOrder");
    expect(problem("(?x)")).toBe("invalidGroup");
    expect(problem("(?<1a>x)")).toBe("groupName");
    expect(problem("(?<a>x)(?<a>y)")).toBe("duplicateName");
    expect(problem(String.raw`\k<missing>(?<a>x)`)).toBe("namedReference");
    expect(problem(String.raw`\q`, "u")).toBe("escape");
    expect(problem("abc\\")).toBe("trailingBackslash");
    expect(problem("abc")).toBeNull();
  });

  it("reads the reason after the pattern, not words inside it", () => {
    expect(problemOf("Invalid regular expression: /(escape/g: Unterminated group")).toBe("unterminatedGroup");
    expect(problemOf("Something else")).toBe("other");
  });
});

describe("runRegex", () => {
  const text = "Pedido 2026-12-05, entrega 2027-01-15.";

  it("finds every match with its groups when global", () => {
    expect(runRegex({ pattern: String.raw`(?<year>\d{4})-(\d{2})-(\d{2})`, flags: "g", text, replacement: null })).toEqual({
      matches: [
        { index: 7, text: "2026-12-05", groups: ["2026", "12", "05"] },
        { index: 27, text: "2027-01-15", groups: ["2027", "01", "15"] },
      ],
      limited: false,
      replaced: null,
    });
  });

  it("finds only the first match without g", () => {
    expect(runRegex({ pattern: String.raw`\d{4}`, flags: "", text, replacement: null }).matches).toEqual([
      { index: 7, text: "2026", groups: [] },
    ]);
  });

  it("marks groups that took no part", () => {
    expect(runRegex({ pattern: "(a)|(b)", flags: "g", text: "ab", replacement: null }).matches).toEqual([
      { index: 0, text: "a", groups: ["a", null] },
      { index: 1, text: "b", groups: [null, "b"] },
    ]);
  });

  it("handles empty matches, unicode and sticky search", () => {
    expect(runRegex({ pattern: "^", flags: "gm", text: "a\nb\nc", replacement: null }).matches.map((match) => match.index)).toEqual([0, 2, 4]);
    expect(runRegex({ pattern: "", flags: "gu", text: "🦙ñ", replacement: null }).matches.map((match) => match.index)).toEqual([0, 2, 3]);
    expect(runRegex({ pattern: "a", flags: "gy", text: "aaba", replacement: null }).matches).toHaveLength(2);
    expect(runRegex({ pattern: "x", flags: "gi", text: "XxX", replacement: null }).matches).toHaveLength(3);
    expect(runRegex({ pattern: "a.b", flags: "gs", text: "a\nb", replacement: null }).matches).toHaveLength(1);
  });

  it("stops listing after the match limit", () => {
    const outcome = runRegex({ pattern: "a", flags: "g", text: "a".repeat(matchLimit + 5), replacement: null });
    expect(outcome.matches).toHaveLength(matchLimit);
    expect(outcome.limited).toBe(true);
  });

  it("previews a replacement with groups, as JavaScript does", () => {
    const pattern = String.raw`(?<year>\d{4})-(\d{2})-(\d{2})`;
    expect(runRegex({ pattern, flags: "g", text, replacement: "$3/$2/$<year>" }).replaced).toBe("Pedido 05/12/2026, entrega 15/01/2027.");
    expect(runRegex({ pattern, flags: "", text, replacement: "[$&]" }).replaced).toBe("Pedido [2026-12-05], entrega 2027-01-15.");
    expect(runRegex({ pattern: "a", flags: "g", text: "banana", replacement: "" }).replaced).toBe("bnn");
    expect(runRegex({ pattern: "a", flags: "y", text: "aab", replacement: "$$" }).replaced).toBe("$ab");
  });
});

describe("captureNames", () => {
  it("lists capture groups in order, with their names", () => {
    expect(captureNames(String.raw`(?<year>\d{4})-(\d{2})(?:-(?<day>\d{2}))?`)).toEqual(["year", null, "day"]);
  });

  it("skips escapes, classes, lookarounds and non-capturing groups", () => {
    expect(captureNames(String.raw`\(a\)[(](?=x)(?!y)(?<=z)(?<!w)(?:v)(u)`)).toEqual([null]);
    expect(captureNames(String.raw`[\]()](b)`)).toEqual([null]);
    expect(captureNames("abc")).toEqual([]);
  });
});

describe("highlight", () => {
  it("splits the text into plain and matched pieces, skipping empty matches", () => {
    const text = "ab12cd3";
    const { matches } = runRegex({ pattern: String.raw`\d*`, flags: "g", text, replacement: null });
    expect(highlight(text, matches)).toEqual([
      { text: "ab", match: null },
      { text: "12", match: 2 },
      { text: "cd", match: null },
      { text: "3", match: 5 },
    ]);
    expect(highlight("", [])).toEqual([]);
    expect(highlight("abc", [])).toEqual([{ text: "abc", match: null }]);
  });
});

describe("flags", () => {
  it("checks and orders flags", () => {
    expect(isFlags("gimsuy")).toBe(true);
    expect(isFlags("")).toBe(true);
    expect(isFlags("gg")).toBe(false);
    expect(isFlags("x")).toBe(false);
    expect(isFlags("uv")).toBe(false);
    expect(sortFlags(["y", "i", "g", "i"])).toBe("giy");
  });

  it("reads a pasted /pattern/flags literal", () => {
    expect(readLiteral(String.raw`/\d+\/x/gi`)).toEqual({ pattern: String.raw`\d+\/x`, flags: "gi" });
    expect(readLiteral("/a/ig ")).toEqual({ pattern: "a", flags: "gi" });
    expect(readLiteral("/a/")).toEqual({ pattern: "a", flags: "" });
    expect(readLiteral("a/b")).toBeNull();
    expect(readLiteral("//")).toBeNull();
    expect(readLiteral("/a/gx")).toBeNull();
  });
});
