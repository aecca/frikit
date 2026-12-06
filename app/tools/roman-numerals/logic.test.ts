import { describe, expect, it } from "vitest";
import { readRoman, romanParts, toRoman } from "./logic";

const read = (text: string, locale = "en-US") => readRoman(text, locale);

describe("readRoman", () => {
  it("turns every number from 1 to 3999 into a numeral and back", () => {
    const seen = new Set<string>();
    for (let value = 1; value <= 3999; value++) {
      const roman = toRoman(value);
      seen.add(roman);
      expect(read(String(value))).toEqual({ kind: "number", value, roman, parts: romanParts(value) });
      expect(read(roman)).toEqual({ kind: "roman", value, roman, parts: romanParts(value) });
    }
    expect(seen.size).toBe(3999);
  });

  it("splits a numeral by thousands, hundreds, tens and units", () => {
    expect(romanParts(1994)).toEqual([
      { roman: "M", value: 1000 },
      { roman: "CM", value: 900 },
      { roman: "XC", value: 90 },
      { roman: "IV", value: 4 },
    ]);
    expect(romanParts(3008)).toEqual([
      { roman: "MMM", value: 3000 },
      { roman: "VIII", value: 8 },
    ]);
  });

  it("suggests the right form when the intent is clear", () => {
    expect(read("IIII")).toEqual({ kind: "fix", written: "IIII", roman: "IV" });
    expect(read("VV")).toEqual({ kind: "fix", written: "VV", roman: "X" });
    expect(read("IC")).toEqual({ kind: "fix", written: "IC", roman: "XCIX" });
    expect(read("MIM")).toEqual({ kind: "fix", written: "MIM", roman: "MCMXCIX" });
    expect(read("MDCCCCX")).toEqual({ kind: "fix", written: "MDCCCCX", roman: "MCMX" });
  });

  it("refuses numerals with no clear meaning", () => {
    expect(read("IIX")).toEqual({ kind: "problem", problem: "invalid" });
    expect(read("IVX")).toEqual({ kind: "problem", problem: "invalid" });
    expect(read("MCMXCIVV")).toEqual({ kind: "problem", problem: "invalid" });
  });

  it("stays between 1 and 3999", () => {
    expect(read("MMMM")).toEqual({ kind: "problem", problem: "range" });
    expect(read("4000")).toEqual({ kind: "problem", problem: "range" });
    expect(read("0")).toEqual({ kind: "problem", problem: "range" });
    expect(read("-5")).toEqual({ kind: "problem", problem: "range" });
    expect(read("−5")).toEqual({ kind: "problem", problem: "range" });
  });

  it("rejects decimals, other letters and junk", () => {
    expect(read("2,5", "es-AR")).toEqual({ kind: "problem", problem: "decimals" });
    expect(read("2.5")).toEqual({ kind: "problem", problem: "decimals" });
    expect(read("hola")).toEqual({ kind: "problem", problem: "letters" });
    expect(read("12abc")).toEqual({ kind: "problem", problem: "letters" });
    expect(read("XIV.")).toEqual({ kind: "problem", problem: "letters" });
    expect(read(",")).toEqual({ kind: "problem", problem: "invalid" });
  });

  it("ignores empty input", () => {
    expect(read("")).toEqual({ kind: "empty" });
    expect(read("   ")).toEqual({ kind: "empty" });
  });

  it("accepts lowercase, spaces and thousands separators", () => {
    expect(read("mcmxciv")).toMatchObject({ kind: "roman", value: 1994, roman: "MCMXCIV" });
    expect(read("iiii")).toEqual({ kind: "fix", written: "IIII", roman: "IV" });
    expect(read("  MCM XCIV ")).toMatchObject({ kind: "roman", value: 1994 });
    expect(read(" 1994\n")).toMatchObject({ kind: "number", roman: "MCMXCIV" });
    expect(read("1.994", "es-AR")).toMatchObject({ kind: "number", value: 1994 });
    expect(read("1,994", "en-US")).toMatchObject({ kind: "number", value: 1994 });
  });
});
