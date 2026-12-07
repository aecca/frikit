import { describe, expect, it } from "vitest";
import { niceScale, tickFormat } from "./chart";

describe("niceScale", () => {
  it("rounds the range out to steps of 1, 2 or 5", () => {
    expect(niceScale(0, 26181.82)).toEqual({ min: 0, max: 30000, ticks: [0, 10000, 20000, 30000] });
    expect(niceScale(0, 26181.82, 8).ticks).toEqual([0, 5000, 10000, 15000, 20000, 25000, 30000]);
    expect(niceScale(2.8, 15.2)).toEqual({ min: 0, max: 20, ticks: [0, 5, 10, 15, 20] });
    expect(niceScale(-0.49, 0.06, 4)).toEqual({ min: -0.6, max: 0.2, ticks: [-0.6, -0.4, -0.2, 0, 0.2] });
    expect(niceScale(0.1, 0.3).ticks).toEqual([0.1, 0.15, 0.2, 0.25, 0.3]);
  });

  it("opens up a flat range", () => {
    expect(niceScale(5, 5).ticks).toEqual([4.4, 4.6, 4.8, 5, 5.2, 5.4, 5.6]);
    expect(niceScale(0, 0)).toEqual({ min: -1, max: 1, ticks: [-1, -0.5, 0, 0.5, 1] });
  });
});

describe("tickFormat", () => {
  it("shows as many decimals as the step needs, in the reader's locale", () => {
    expect([0, 0.5, 1].map(tickFormat([0, 0.5, 1], "es-AR"))).toEqual(["0", "0,5", "1"]);
    expect([0.1, 0.15].map(tickFormat([0.1, 0.15, 0.2], "en-US"))).toEqual(["0.1", "0.15"]);
    expect([10000, 30000].map(tickFormat([0, 10000, 20000, 30000], "pt-BR"))).toEqual(["10.000", "30.000"]);
  });

  it("shortens large values", () => {
    expect([500000, 1500000].map(tickFormat([0, 500000, 1000000, 1500000], "en-US"))).toEqual(["500K", "1.5M"]);
  });
});
