import { describe, expect, it } from "vitest";
import { keyed } from "./keys";

describe("keyed", () => {
  it("keeps the order and tells repeated names apart", () => {
    const rows = [{ name: "a" }, { name: "b" }, { name: "a" }];
    expect(keyed(rows, (row) => row.name)).toEqual([
      { key: "a-0", item: rows[0] },
      { key: "b-0", item: rows[1] },
      { key: "a-1", item: rows[2] },
    ]);
  });
});
