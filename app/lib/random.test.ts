import { describe, expect, it } from "vitest";
import { randomIntFrom, secureRandomInt, seededRandomInt, shuffle } from "./random";

describe("randomIntFrom", () => {
  it("throws away values that would make some results more likely", () => {
    const values = [0xffffffff, 7];
    const random = randomIntFrom((buffer) => {
      buffer[0] = values.shift() ?? 0;
    });
    expect(random(3)).toBe(1);
    expect(values).toEqual([]);
  });

  it("keeps the last value below the cut", () => {
    const values = [4294967244, 4294967243];
    const random = randomIntFrom((buffer) => {
      buffer[0] = values.shift() ?? 0;
    });
    expect(random(68)).toBe(67);
    expect(values).toEqual([]);
  });

  it("stays in range with the browser's secure source", () => {
    for (let round = 0; round < 1000; round++) {
      const value = secureRandomInt(7);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(7);
    }
  });

  it("repeats itself for the same seed", () => {
    const first = seededRandomInt(9);
    const second = seededRandomInt(9);
    expect(Array.from({ length: 20 }, () => first(100))).toEqual(Array.from({ length: 20 }, () => second(100)));
  });
});

describe("shuffle", () => {
  it("is a Fisher–Yates shuffle that leaves the input alone", () => {
    const items = ["a", "b", "c", "d"];
    expect(shuffle(items, () => 0)).toEqual(["b", "c", "d", "a"]);
    expect(shuffle(items, (max) => max - 1)).toEqual(["a", "b", "c", "d"]);
    expect(items).toEqual(["a", "b", "c", "d"]);
  });

  it("gives every order the same chance", () => {
    const random = seededRandomInt(42);
    const seen = new Map<string, number>();
    for (let round = 0; round < 60000; round++) {
      const key = shuffle(["a", "b", "c"], random).join("");
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    expect(seen.size).toBe(6);
    for (const count of seen.values()) expect(Math.abs(count - 10000)).toBeLessThan(400);
  });

  it("keeps every item with the browser's secure source", () => {
    expect(shuffle([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5]);
  });
});
