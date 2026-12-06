import { describe, expect, it } from "vitest";
import { orderBy } from "./sortable";

describe("orderBy", () => {
  it("puts the items in the order of the ids", () => {
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(orderBy(items, ["c", "a", "b"]).map((item) => item.id)).toEqual(["c", "a", "b"]);
  });

  it("keeps items missing from the ids at the end, in their order", () => {
    const items = [{ id: "a" }, { id: "new" }, { id: "b" }, { id: "late" }];
    expect(orderBy(items, ["b", "a"]).map((item) => item.id)).toEqual(["b", "a", "new", "late"]);
  });
});
