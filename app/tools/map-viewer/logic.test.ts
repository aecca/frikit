import { describe, expect, it } from "vitest";
import {
  computeMapStats,
  haversineKm,
  parseMapText,
  sampleGeoJson,
  toCoordsCsv,
  toGeoJsonString,
  toGpxString,
  toKmlString,
} from "./logic";

describe("map-viewer logic", () => {
  it("parses GeoJSON and computes accurate Haversine route distance and polygon area", () => {
    const features = parseMapText(sampleGeoJson, "ruta.geojson");
    expect(features).toHaveLength(5);
    const stats = computeMapStats(features);
    expect(stats.points).toBe(3);
    expect(stats.lines).toBe(1);
    expect(stats.polygons).toBe(1);
    expect(stats.distanceKm).toBeGreaterThan(350);
    expect(stats.areaKm2).toBeGreaterThan(1000);
    // Lima to Paracas approx 215 km straight line
    expect(haversineKm([-77.0428, -12.0464], [-76.2508, -13.8357])).toBeGreaterThan(200);
  });

  it("converts cleanly between GeoJSON, GPX, KML, and CSV round-trip", () => {
    const features = parseMapText(sampleGeoJson);
    const gpx = toGpxString(features);
    expect(parseMapText(gpx, "ruta.gpx").length).toBeGreaterThanOrEqual(4);

    const kml = toKmlString(features);
    expect(parseMapText(kml, "ruta.kml")).toHaveLength(5);

    expect(JSON.parse(toGeoJsonString(features)).features).toHaveLength(5);
    expect(toCoordsCsv(features)).toContain("Lima,Point,-77.0428,-12.0464");
  });
});
