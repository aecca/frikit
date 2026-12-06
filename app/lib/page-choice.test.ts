import { describe, expect, it } from "vitest";
import { isWrong, pageList, quickRange, rangeMessage, readRange, spanRange, startRange, wholeRange } from "./page-choice";

const texts = {
  label: "Páginas",
  empty: "empty",
  unreadable: (text: string) => `unreadable ${text}`,
  missing: (page: number, total: number) => `missing ${page} ${total}`,
  reversed: (from: number, to: number) => `reversed ${from} ${to}`,
};

describe("readRange", () => {
  it("turns the written pages into sorted page indexes without repeats", () => {
    expect(readRange("5, 1-3, 2", 6)).toEqual({ pages: [0, 1, 2, 4], problem: null });
    expect(readRange(wholeRange(4), 4).pages).toEqual([0, 1, 2, 3]);
    expect(readRange(wholeRange(1), 1).pages).toEqual([0]);
  });

  it("says what is wrong with the text", () => {
    expect(readRange(" ", 3).problem).toEqual({ kind: "empty" });
    expect(readRange("9", 3).problem).toEqual({ kind: "missing", page: 9 });
    expect(isWrong(readRange("", 3).problem)).toBe(false);
    expect(isWrong(readRange("3-1", 3).problem)).toBe(true);
  });
});

describe("quickRange", () => {
  it("writes odd, even and all pages as ranges", () => {
    expect(quickRange("odd", 5)).toBe("1, 3, 5");
    expect(quickRange("even", 5)).toBe("2, 4");
    expect(quickRange("all", 5)).toBe("1-5");
    expect(wholeRange(1)).toBe("1");
    expect(spanRange(2, 2)).toBe("2");
    expect(spanRange(2, 9)).toBe("2-9");
  });
});

describe("rangeMessage", () => {
  it("describes each problem with the page count", () => {
    expect(rangeMessage(texts, { kind: "empty" }, 4)).toBe("empty");
    expect(rangeMessage(texts, { kind: "unreadable", text: "x" }, 4)).toBe("unreadable x");
    expect(rangeMessage(texts, { kind: "missing", page: 7 }, 4)).toBe("missing 7 4");
    expect(rangeMessage(texts, { kind: "reversed", from: 3, to: 1 }, 4)).toBe("reversed 3 1");
  });
});

describe("startRange", () => {
  it("starts with the pages asked for when this PDF has them, and with every page otherwise", () => {
    expect(startRange("2-4", 6)).toBe("2-4");
    expect(startRange("2-5", 4)).toBe("1-4");
    expect(startRange(undefined, 3)).toBe("1-3");
  });
});

describe("pageList", () => {
  it("lists every page index once", () => {
    expect(pageList(3)).toEqual([0, 1, 2]);
  });
});
