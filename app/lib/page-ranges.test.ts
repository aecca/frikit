import { describe, expect, it } from "vitest";
import { parseRanges, quickPages, rangesOf, rangeText } from "./page-ranges";

describe("parseRanges", () => {
  it("reads pages and ranges in the order they were written", () => {
    expect(parseRanges("1-3, 5, 8-10", 10)).toEqual({
      ok: true,
      ranges: [
        { from: 1, to: 3 },
        { from: 5, to: 5 },
        { from: 8, to: 10 },
      ],
    });
    expect(parseRanges("7, 2", 10)).toEqual({ ok: true, ranges: [{ from: 7, to: 7 }, { from: 2, to: 2 }] });
  });

  it("forgives spaces, other dashes, semicolons and stray commas", () => {
    const expected = { ok: true, ranges: [{ from: 1, to: 3 }, { from: 5, to: 5 }] };
    expect(parseRanges("  1 - 3 ,5 ", 10)).toEqual(expected);
    expect(parseRanges("1–3, 5", 10)).toEqual(expected);
    expect(parseRanges("1—3; 5", 10)).toEqual(expected);
    expect(parseRanges("1−3 5", 10)).toEqual(expected);
    expect(parseRanges("1-3, 5,", 10)).toEqual(expected);
    expect(parseRanges(",1-3,, 5", 10)).toEqual(expected);
  });

  it("runs an open range to the last page or from the first one", () => {
    expect(parseRanges("5-", 10)).toEqual({ ok: true, ranges: [{ from: 5, to: 10 }] });
    expect(parseRanges("8 -", 8)).toEqual({ ok: true, ranges: [{ from: 8, to: 8 }] });
    expect(parseRanges("-3", 10)).toEqual({ ok: true, ranges: [{ from: 1, to: 3 }] });
  });

  it("says when there is nothing to read", () => {
    expect(parseRanges("", 10)).toEqual({ ok: false, problem: { kind: "empty" } });
    expect(parseRanges(" , ; ", 10)).toEqual({ ok: false, problem: { kind: "empty" } });
  });

  it("points at the first part it cannot read", () => {
    expect(parseRanges("1-3, abc", 10)).toEqual({ ok: false, problem: { kind: "unreadable", text: "abc" } });
    expect(parseRanges("1-3-5", 10)).toEqual({ ok: false, problem: { kind: "unreadable", text: "1-3-5" } });
    expect(parseRanges("2, -", 10)).toEqual({ ok: false, problem: { kind: "unreadable", text: "-" } });
    expect(parseRanges("1.5", 10)).toEqual({ ok: false, problem: { kind: "unreadable", text: "1.5" } });
  });

  it("refuses pages the PDF does not have", () => {
    expect(parseRanges("1-3, 12", 10)).toEqual({ ok: false, problem: { kind: "missing", page: 12 } });
    expect(parseRanges("8-12", 10)).toEqual({ ok: false, problem: { kind: "missing", page: 12 } });
    expect(parseRanges("11-", 10)).toEqual({ ok: false, problem: { kind: "missing", page: 11 } });
    expect(parseRanges("0-2", 10)).toEqual({ ok: false, problem: { kind: "missing", page: 0 } });
  });

  it("refuses a range written backwards", () => {
    expect(parseRanges("5-3", 10)).toEqual({ ok: false, problem: { kind: "reversed", from: 5, to: 3 } });
  });
});

describe("rangesOf", () => {
  it("joins neighbouring pages into ranges", () => {
    expect(rangesOf([5, 1, 2, 3, 8, 9])).toEqual([
      { from: 1, to: 3 },
      { from: 5, to: 5 },
      { from: 8, to: 9 },
    ]);
  });

  it("ignores repeated pages", () => {
    expect(rangeText(rangesOf([2, 2, 3]))).toBe("2-3");
  });
});

describe("quickPages", () => {
  it("picks odd and even pages", () => {
    expect(quickPages("odd", 5)).toEqual([1, 3, 5]);
    expect(quickPages("even", 5)).toEqual([2, 4]);
    expect(quickPages("all", 3)).toEqual([1, 2, 3]);
    expect(quickPages("none", 3)).toEqual([]);
  });
});
