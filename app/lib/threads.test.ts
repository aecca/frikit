import { describe, expect, it } from "vitest";
import { threadCount } from "./threads";

describe("threadCount", () => {
  it("leaves one core free and stays under the limit", () => {
    expect(threadCount(8, true)).toBe(7);
    expect(threadCount(4, true)).toBe(3);
    expect(threadCount(2, true)).toBe(2);
    expect(threadCount(64, true)).toBe(16);
    expect(threadCount(18, true, 8)).toBe(8);
  });

  it("uses one thread without isolation or a known core count", () => {
    expect(threadCount(8, false)).toBe(1);
    expect(threadCount(Number.NaN, true)).toBe(1);
    expect(threadCount(0, true)).toBe(1);
  });
});
