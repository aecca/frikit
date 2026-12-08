import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields, linkValues, start, valuesFrom } from "./link";
import { readPairs, readSeries } from "./logic";

describe("stats link", () => {
  it("reads back a series in the reader's own number format", () => {
    const data = "12,5 14 16,25\n1.234,5 abc";
    const written = writeLink(linkFields, linkValues({ ...start, data }), "es-AR");
    expect(written).toBe("tab=descriptive&data=12.5,14,16.25,1234.5");
    const spanish = valuesFrom(readLink(linkFields, written, "es-AR"));
    expect(spanish.data).toBe("12,5; 14; 16,25; 1234,5");
    expect(readSeries(spanish.data, "es-AR").values).toEqual([12.5, 14, 16.25, 1234.5]);
    const english = valuesFrom(readLink(linkFields, written, "en-US"));
    expect(english.data).toBe("12.5, 14, 16.25, 1234.5");
    expect(readSeries(english.data, "en-US").values).toEqual([12.5, 14, 16.25, 1234.5]);
  });

  it("keeps three decimals as decimals", () => {
    const found = readLink(linkFields, "#data=1.234,2", "es-AR");
    expect(readSeries(found.data ?? "", "es-AR").values).toEqual([1.234, 2]);
  });

  it("reads back pairs and the value to predict", () => {
    const values = { ...start, tab: "regression" as const, x: "12,5" };
    const written = writeLink(linkFields, linkValues(values), "es-AR");
    expect(written).toBe("tab=regression&pairs=1,2.8,2,4.9,3,7.2,4,8.9,5,11.4,6,13.1,7,15.2&x=12.5");
    const found = valuesFrom(readLink(linkFields, written, "es-AR"));
    expect(found.x).toBe("12,5");
    expect(readPairs(found.pairs, "es-AR").points).toEqual(readPairs(start.pairs, "en-US").points);
  });

  it("ignores broken lists", () => {
    expect(readLink(linkFields, "#data=1,,2&pairs=1,2,3&tab=table", "en-US")).toEqual({});
  });
});
