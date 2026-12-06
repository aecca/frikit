import { describe, expect, it } from "vitest";
import {
  coverCrop,
  edgeTime,
  limitSpan,
  movedEdge,
  moveEdge,
  nearestEdge,
  snap,
  tileCount,
  tileDecodeWidth,
  tileTimes,
  timeAt,
} from "./timeline";

describe("timeline", () => {
  it("turns a pointer position into a time on the video", () => {
    expect(timeAt(150, 600, 20)).toBe(5);
    expect(timeAt(-10, 600, 20)).toBe(0);
    expect(timeAt(700, 600, 20)).toBe(20);
    expect(timeAt(10, 0, 20)).toBe(0);
  });

  it("snaps to tenths like the time fields", () => {
    expect(snap(5.27)).toBeCloseTo(5.3);
    expect(snap(0.04)).toBe(0);
  });

  it("picks the closest edge, and the outer one outside the selection", () => {
    expect(nearestEdge([4, 10], 2)).toBe(0);
    expect(nearestEdge([4, 10], 6)).toBe(0);
    expect(nearestEdge([4, 10], 8)).toBe(1);
    expect(nearestEdge([4, 10], 15)).toBe(1);
  });
});

describe("limitSpan", () => {
  it("keeps the span inside the media", () => {
    expect(limitSpan([-3, 500], 200)).toEqual([0, 200]);
    expect(limitSpan([50, 50], 200)).toEqual([49.9, 50]);
  });

  it("moves the other end when the span gets too long", () => {
    expect(limitSpan([10, 100], 200, 40, 0)).toEqual([10, 50]);
    expect(limitSpan([10, 100], 200, 40, 1)).toEqual([60, 100]);
    expect(limitSpan([190, 200], 200, 40, 0)).toEqual([190, 200]);
  });

  it("keeps the shortest length asked for, or the whole media when it is shorter", () => {
    expect(limitSpan([5, 5], 20, Infinity, 1, 0.5)).toEqual([4.5, 5]);
    expect(limitSpan([0, 3], 0.1, Infinity, 0, 0.5)).toEqual([0, 0.1]);
  });
});

describe("moveEdge", () => {
  it("moves one edge and keeps the other", () => {
    expect(moveEdge([4, 10], 0, 2, 20)).toEqual([2, 10]);
    expect(moveEdge([4, 10], 1, 12, 20)).toEqual([4, 12]);
  });

  it("never lets the edges cross or leave the video", () => {
    expect(moveEdge([4, 10], 0, 15, 20)).toEqual([9.9, 10]);
    expect(moveEdge([4, 10], 1, 1, 20)).toEqual([4, 4.1]);
    expect(moveEdge([4, 10], 0, -3, 20)).toEqual([0, 10]);
    expect(moveEdge([4, 10], 1, 30, 20)).toEqual([4, 20]);
  });

  it("drags the other edge along past the longest length, like the slider", () => {
    expect(moveEdge([4, 10], 0, 1, 20, 0.1, 6)).toEqual([1, 7]);
    expect(moveEdge([4, 10], 1, 13, 20, 0.1, 6)).toEqual([7, 13]);
    expect(moveEdge([4, 10], 1, 25, 20, 0.1, 6)).toEqual([14, 20]);
  });
});

describe("following the edges", () => {
  it("tells which edge the person moved, even when the other followed", () => {
    expect(movedEdge([4, 10], [3, 10])).toBe(0);
    expect(movedEdge([4, 10], [4, 11])).toBe(1);
    expect(movedEdge([4, 10], [1, 7])).toBe(0);
    expect(movedEdge([4, 10], [7, 13])).toBe(1);
    expect(movedEdge([4, 10], [4, 10])).toBeNull();
  });

  it("shows the first frame of the start and the last frame before the end", () => {
    expect(edgeTime([4, 10], 0)).toBe(4);
    expect(edgeTime([4, 10], 1)).toBeCloseTo(9.999);
    expect(edgeTime([4, 4], 1)).toBe(4);
  });
});

describe("thumbnail strip", () => {
  it("fits about one frame per tile, between 4 and 24 tiles", () => {
    expect(tileCount(880, 44, 16 / 9)).toBe(11);
    expect(tileCount(350, 44, 16 / 9)).toBe(4);
    expect(tileCount(880, 44, 9 / 16)).toBe(24);
    expect(tileCount(350, 44, 9 / 16)).toBe(14);
    expect(tileCount(0, 44, 1)).toBe(0);
  });

  it("takes each frame from the middle of its tile", () => {
    expect(tileTimes(20, 4)).toEqual([2.5, 7.5, 12.5, 17.5]);
  });

  it("decodes frames just big enough to cover a tile on the screen", () => {
    expect(tileDecodeWidth({ width: 80, height: 44 }, 16 / 9, 2)).toBe(160);
    expect(tileDecodeWidth({ width: 25, height: 44 }, 9 / 16, 2)).toBe(64);
    expect(tileDecodeWidth({ width: 300, height: 44 }, 16 / 9, 3)).toBe(480);
  });

  it("crops the middle of a frame to fill a tile", () => {
    expect(coverCrop({ width: 160, height: 90 }, { width: 45, height: 45 })).toEqual({ x: 35, y: 0, width: 90, height: 90 });
    expect(coverCrop({ width: 90, height: 160 }, { width: 90, height: 90 })).toEqual({ x: 0, y: 35, width: 90, height: 90 });
  });
});
