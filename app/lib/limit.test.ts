import { describe, expect, it } from "vitest";
import { mapLimit } from "./limit";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("mapLimit", () => {
  it("keeps the results in the order of the items", async () => {
    const results = await mapLimit([30, 5, 20, 1], 2, async (ms, index) => {
      await pause(ms);
      return index * 10;
    });
    expect(results).toEqual([0, 10, 20, 30]);
  });

  it("never runs more than the limit at once", async () => {
    let running = 0;
    let most = 0;
    await mapLimit(Array.from({ length: 9 }, (_, index) => index), 3, async () => {
      running += 1;
      most = Math.max(most, running);
      await pause(2);
      running -= 1;
    });
    expect(most).toBe(3);
  });

  it("runs one item after another with a limit of one", async () => {
    const order: string[] = [];
    await mapLimit(["a", "b", "c"], 1, async (item) => {
      order.push(`start ${item}`);
      await pause(1);
      order.push(`end ${item}`);
    });
    expect(order).toEqual(["start a", "end a", "start b", "end b", "start c", "end c"]);
  });

  it("stops starting items after one fails", async () => {
    const started: number[] = [];
    await expect(
      mapLimit([1, 2, 3, 4], 1, async (item) => {
        started.push(item);
        if (item === 2) throw new Error("falló");
        return item;
      }),
    ).rejects.toThrow("falló");
    expect(started).toEqual([1, 2]);
  });

  it("returns an empty list for no items", async () => {
    expect(await mapLimit([], 4, async () => 1)).toEqual([]);
  });
});
