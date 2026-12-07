import { describe, expect, it } from "vitest";
import { distanceM, earthSurfaceM2, pathLengthM, polygonAreaM2, ringAreaM2 } from "./geodesy";

const a = 6378137;
const f = 1 / 298.257223563;
const e2 = f * (2 - f);
const e = Math.sqrt(e2);
const radians = Math.PI / 180;

function q(lat: number) {
  const s = Math.sin(lat * radians);
  return (1 - e2) * (s / (1 - e2 * s * s) - Math.log((1 - e * s) / (1 + e * s)) / (2 * e));
}

function cellArea(west: number, east: number, south: number, north: number) {
  return (east - west) * radians * ((a * a) / 2) * (q(north) - q(south));
}

function dms(degrees: number, minutes: number, seconds: number) {
  return degrees + minutes / 60 + seconds / 3600;
}

describe("map-viewer geodesy", () => {
  it("matches Vincenty's Flinders Peak to Buninyong example", () => {
    const meters = distanceM(dms(144, 25, 29.5244), -dms(37, 57, 3.7203), dms(143, 55, 35.3839), -dms(37, 39, 10.1561));
    expect(meters).toBeCloseTo(54972.271, 2);
  });

  it("measures short steps on the ellipsoid, not on a sphere", () => {
    expect(distanceM(0, 0, 0.005, 0)).toBeCloseTo(a * 0.005 * radians, 4);
    expect(distanceM(0, 0, 0, 0.005)).toBeCloseTo(a * (1 - e2) * 0.005 * radians, 4);
    expect(distanceM(0, 0, 0, 90)).toBeCloseTo(10001965.729, 2);
    expect(distanceM(0, -90, 0, 90)).toBeCloseTo(20003931.459, 2);
  });

  it("keeps short and long formulas in agreement", () => {
    for (const lat of [-60, -12, 0, 33, 52, 75]) {
      const split = distanceM(13.4, lat, 13.43, lat + 0.03);
      const pieces = pathLengthM([
        [13.4, lat],
        [13.405, lat + 0.005],
        [13.41, lat + 0.01],
        [13.415, lat + 0.015],
        [13.42, lat + 0.02],
        [13.425, lat + 0.025],
        [13.43, lat + 0.03],
      ]);
      expect(Math.abs(split - pieces)).toBeLessThan(0.01);
    }
  });

  it("crosses the antimeridian the short way", () => {
    expect(distanceM(179.995, 0, -179.995, 0)).toBeCloseTo(a * 0.01 * radians, 3);
    expect(distanceM(179.5, 0, -179.5, 0)).toBeCloseTo(a * radians, 0);
  });

  it("falls back to a great circle for antipodal points", () => {
    const meters = distanceM(0, 0, 180, 0);
    expect(Number.isFinite(meters)).toBe(true);
    expect(Math.abs(meters - 20003931.459) / 20003931.459).toBeLessThan(0.001);
  });

  it("computes WGS84 areas", () => {
    expect(earthSurfaceM2 / 1e6).toBeCloseTo(510065621.724, 2);
    expect(ringAreaM2([[0, 0], [90, 0], [0, 90], [0, 0]]) / (earthSurfaceM2 / 8)).toBeCloseTo(1, 12);
    const square = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
    expect(Math.abs(ringAreaM2(square) - cellArea(0, 1, 0, 1))).toBeLessThan(400_000);
    expect(ringAreaM2([...square].reverse())).toBeCloseTo(ringAreaM2(square), 3);
  });

  it("subtracts holes", () => {
    const outer = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
    const hole = [[0.25, 0.25], [0.25, 0.75], [0.75, 0.75], [0.75, 0.25], [0.25, 0.25]];
    const area = polygonAreaM2([outer, hole]);
    const expected = cellArea(0, 1, 0, 1) - cellArea(0.25, 0.75, 0.25, 0.75);
    expect(Math.abs(area - expected)).toBeLessThan(1_000_000);
    expect(area / 1e6).toBeGreaterThan(9230);
    expect(area / 1e6).toBeLessThan(9233);
  });

  it("handles rings across the antimeridian and around a pole", () => {
    const across = [[179.5, 0], [-179.5, 0], [-179.5, 1], [179.5, 1], [179.5, 0]];
    expect(ringAreaM2(across)).toBeCloseTo(ringAreaM2([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]), 0);
    const cap = Array.from({ length: 361 }, (_, index) => [index - 180, 80]);
    expect(Math.abs(ringAreaM2(cap) - cellArea(-180, 180, 80, 90)) / cellArea(-180, 180, 80, 90)).toBeLessThan(0.0001);
  });
});
