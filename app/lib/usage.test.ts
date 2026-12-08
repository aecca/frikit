import { describe, expect, test } from "vitest";
import { readUsageSummary } from "./usage";

describe("usage summary from the server", () => {
  test("keeps the window, the total and the counts of known tools", () => {
    expect(readUsageSummary({ days: 30, since: "2026-11-08", uses: 1250, tools: { "pdf-merge": 900, "qr-code": 350 } })).toEqual({
      days: 30,
      uses: 1250,
      tools: { "pdf-merge": 900, "qr-code": 350 },
    });
  });

  test("drops unknown tools and counts that are not whole numbers", () => {
    expect(readUsageSummary({ days: 30, uses: 5, tools: { "pdf-merge": 2, nope: 3, "qr-code": 1.5, "image-resize": -4 } })?.tools).toEqual({
      "pdf-merge": 2,
    });
  });

  test("refuses answers without a window, a total or the tools", () => {
    expect(readUsageSummary(null)).toBeNull();
    expect(readUsageSummary("30")).toBeNull();
    expect(readUsageSummary({ days: 0, uses: 1, tools: {} })).toBeNull();
    expect(readUsageSummary({ days: 30, uses: "1", tools: {} })).toBeNull();
    expect(readUsageSummary({ days: 30, uses: 1 })).toBeNull();
  });
});
