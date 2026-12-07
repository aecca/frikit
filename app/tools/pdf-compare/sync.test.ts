import { describe, expect, it } from "vitest";
import { follow } from "./sync";

describe("follow", () => {
  const anchors = [0, 0, 1, 2, 2, 2.5];

  it("maps a place in one document to the same text in the other", () => {
    expect(follow(anchors, 0.5, "a", 10)).toBeCloseTo(1);
    expect(follow(anchors, 1.5, "a", 10)).toBeCloseTo(2.25);
    expect(follow(anchors, 2.25, "b", 10)).toBeCloseTo(1.5);
  });

  it("keeps the same distance outside the matched text and stays inside the document", () => {
    expect(follow(anchors, 3, "a", 10)).toBeCloseTo(3.5);
    expect(follow(anchors, 3, "a", 2.9)).toBeCloseTo(2.9);
    expect(follow([1, 0.2, 2, 1.2], 0.5, "a", 5)).toBe(0);
  });

  it("scrolls the other side by the same amount when nothing matched", () => {
    expect(follow([], 1.25, "b", 4)).toBe(1.25);
    expect(follow([], 7, "b", 4)).toBe(4);
  });
});
